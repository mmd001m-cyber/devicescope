import { Inject, Body, CanActivate, ConflictException, Controller, ExecutionContext, ForbiddenException, Get, HttpCode, Injectable, OnModuleDestroy, OnModuleInit, Post, Query, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import type { Request, Response } from 'express';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { credentials, login as loginInput, passwordChange, passwordOnly, recovery, usernameQuery } from './schemas';
import { audit } from './audit';
import { parse } from './common';
import { RateLimiter } from './limit';

// OWASP scrypt profile: N=2^15, r=8, p=3 (32 MiB per hash), 16-byte salt, 64-byte key.
const PARAMS = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const FORMAT = /^scrypt\$32768\$8\$3\$([a-f0-9]{32})\$([a-f0-9]{128})$/;
const derive = (p: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) => scrypt(p, salt, 64, PARAMS, (e, k) => (e ? no(e) : ok(k))));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const makeRecoveryCodes = () => [randomBytes(32).toString('hex'), randomBytes(32).toString('hex')];
const recoveryFingerprint = (codes: string[]) => sha(codes.join('.'));
const recoverySecret = (codes: string[]) => codes.join('.');
const COOKIE = 'ds_session';
const TTL = 7 * 86_400_000;
const REMEMBER_TTL = 30 * 86_400_000;
export type Authed = Request & { userId: string; sessionId: string };

async function hash(password: string) {
  const salt = randomBytes(16);
  return `scrypt$32768$8$3$${salt.toString('hex')}$${(await derive(password, salt)).toString('hex')}`;
}
async function matches(password: string, stored?: string) {
  const m = stored?.match(FORMAT);
  // Unknown or malformed hashes still cost one derivation, so timing does not reveal accounts.
  const key = await derive(password, m ? Buffer.from(m[1], 'hex') : Buffer.alloc(16));
  return !!m && timingSafeEqual(key, Buffer.from(m[2], 'hex'));
}

export const allowedOrigins = () => (process.env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);

// Writes need the custom header; a browser Origin, when sent, must be on the allowlist.
function csrf(req: Request) {
  if (req.method === 'GET') return;
  const origin = req.headers.origin;
  if (req.headers['x-requested-with'] !== 'devicescope' || (origin && !allowedOrigins().includes(origin)))
    throw new ForbiddenException('Request rejected');
}

@Injectable()
export class SessionCleanup implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}
  run() {
    return this.db.session.deleteMany({ where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { not: null } }] } });
  }
  async onModuleInit() {
    await this.run();
    this.timer = setInterval(() => void this.run().catch(() => console.error('Session cleanup failed')), 3_600_000);
    this.timer.unref();
  }
  onModuleDestroy() { clearInterval(this.timer); }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Authed>();
    csrf(req);
    const token = req.headers.cookie?.match(new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})`))?.[1];
    const s = token ? await this.db.session.findUnique({ where: { refreshHash: sha(token) } }) : null;
    if (!s || s.revokedAt || s.expiresAt < new Date()) throw new UnauthorizedException();
    req.userId = s.userId;
    req.sessionId = s.id;
    return true;
  }
}

@Controller('auth')
export class AuthController {
  private limiter = new RateLimiter();
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}

  private async start(userId: string, res: Response, ttl = TTL) {
    const token = randomBytes(32).toString('hex');
    await this.db.session.create({ data: { userId, refreshHash: sha(token), expiresAt: new Date(Date.now() + ttl) } });
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: ttl, path: '/' });
  }

  // A hint for the sign-up screen; the unique index is what actually prevents duplicates.
  @Get('username-available')
  async available(@Query() query: unknown, @Req() req: Request) {
    this.limiter.hit(`name:${req.ip}`, 60);
    const { username } = parse(usernameQuery, query);
    return { available: !(await this.db.user.findUnique({ where: { username }, select: { id: true } })) };
  }

  @Post('register')
  async register(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    csrf(req);
    this.limiter.hit(`ip:${req.ip}`, 20);
    if (process.env.ALLOW_REGISTRATION !== 'true') throw new ForbiddenException('Registration is closed');
    const { username, password } = parse(credentials, body);
    if (await this.db.user.findUnique({ where: { username } })) throw new ConflictException('Username is taken');
    const passwordHash = await hash(password);
    let codes: string[] = [];
    let user: { id: string; username: string } | undefined;
    // The database unique index is the final authority. Retry only recovery-fingerprint collisions.
    for (let attempt = 0; attempt < 5 && !user; attempt++) {
      codes = makeRecoveryCodes();
      try {
        const fingerprint = recoveryFingerprint(codes);
        user = await this.db.$transaction(async (tx) => {
          const created = await tx.user.create({ data: { username, passwordHash, recoveryHash: await hash(recoverySecret(codes)), recoveryFingerprint: fingerprint }, select: { id: true, username: true } });
          await tx.recoveryCodeFingerprint.create({ data: { fingerprint } });
          return created;
        });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          const target = String(e.meta?.target ?? '');
          if (target.includes('fingerprint')) continue;
          throw new ConflictException('Username is taken');
        }
        throw e;
      }
    }
    if (!user) throw new ConflictException('Could not allocate a unique recovery code; try again');
    await this.start(user.id, res);
    return { username, recoveryCodes: codes };
  }

  // Sets a new password, replaces the words and ends every session.
  @Post('recover') @HttpCode(200)
  async recover(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    csrf(req);
    this.limiter.hit(`ip:${req.ip}`, 20);
    const { code1, code2, newPassword } = parse(recovery, body);
    const suppliedCodes = [code1, code2];
    const suppliedFingerprint = recoveryFingerprint(suppliedCodes);
    this.limiter.hit(`recover:${suppliedFingerprint}:${req.ip}`, 5);
    this.limiter.hit(`recover:${req.ip}`, 100);
    const user = await this.db.user.findUnique({ where: { recoveryFingerprint: suppliedFingerprint } });
    const wrong = new UnauthorizedException('Invalid recovery codes');
    const validCodes = await matches(recoverySecret(suppliedCodes), user?.recoveryHash);
    if (!user || !validCodes) throw wrong;
    let next: string[] = [];
    let completed = false;
    // Historical fingerprints are never deleted: even rotated codes can never be reissued.
    for (let attempt = 0; attempt < 5 && !completed; attempt++) {
      next = makeRecoveryCodes();
      const fingerprint = recoveryFingerprint(next);
      const data = { passwordHash: await hash(newPassword), recoveryHash: await hash(recoverySecret(next)), recoveryFingerprint: fingerprint };
      try {
        await this.db.$transaction(async (tx) => {
          const { count } = await tx.user.updateMany({ where: { id: user.id, recoveryHash: user.recoveryHash }, data });
          if (!count) throw wrong;
          await tx.recoveryCodeFingerprint.create({ data: { fingerprint } });
          await tx.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
          await tx.pairingCode.deleteMany({ where: { userId: user.id } });
          await audit(tx, { userId: user.id, ip: req.ip }, 'auth.recover');
        });
        completed = true;
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && String(e.meta?.target ?? '').includes('fingerprint')) continue;
        throw e;
      }
    }
    if (!completed) throw new ConflictException('Could not allocate a never-before-used recovery code; try again');
    await this.start(user.id, res);
    return { recoveryCodes: next };
  }

  @Post('recovery-words') @HttpCode(200) @UseGuards(AuthGuard)
  async newWords(@Body() body: unknown, @Req() req: Authed) {
    this.limiter.hit(`password:${req.userId}`, 5);
    const { password } = parse(passwordOnly, body);
    const user = await this.db.user.findUniqueOrThrow({ where: { id: req.userId } });
    if (!(await matches(password, user.passwordHash))) throw new ForbiddenException('Wrong password');
    let codes: string[] = [];
    let updated = false;
    for (let attempt = 0; attempt < 5 && !updated; attempt++) {
      codes = makeRecoveryCodes();
      const fingerprint = recoveryFingerprint(codes);
      try {
        await this.db.$transaction(async (tx) => {
          await tx.recoveryCodeFingerprint.create({ data: { fingerprint } });
          await tx.user.update({ where: { id: req.userId }, data: { recoveryHash: await hash(recoverySecret(codes)), recoveryFingerprint: fingerprint } });
          await audit(tx, req, 'auth.recovery-words');
        });
        updated = true;
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && String(e.meta?.target ?? '').includes('fingerprint')) continue;
        throw e;
      }
    }
    if (!updated) throw new ConflictException('Could not allocate a never-before-used recovery code; try again');
    return { recoveryCodes: codes };
  }

  @Post('login') @HttpCode(200)
  async login(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    csrf(req);
    this.limiter.hit(`ip:${req.ip}`, 20);
    const { username, password, remember } = parse(loginInput, body);
    // Per username and IP, so a stranger cannot lock the owner out. The wider cap slows distributed guessing.
    this.limiter.hit(`name-ip:${username}:${req.ip}`, 5);
    this.limiter.hit(`name:${username}:all`, 100);
    const user = await this.db.user.findUnique({ where: { username } });
    if (!(await matches(password, user?.passwordHash)) || !user) throw new UnauthorizedException('Wrong username or password');
    await this.start(user.id, res, remember ? REMEMBER_TTL : TTL);
    await audit(this.db, { userId: user.id, ip: req.ip }, 'auth.login');
    return { username };
  }

  @Get('me') @UseGuards(AuthGuard)
  me(@Req() req: Authed) {
    return this.db.user.findUnique({ where: { id: req.userId }, select: { username: true, createdAt: true } });
  }

  @Post('logout') @HttpCode(200) @UseGuards(AuthGuard)
  async logout(@Req() req: Authed, @Res({ passthrough: true }) res: Response) {
    await this.db.session.update({ where: { id: req.sessionId }, data: { revokedAt: new Date() } });
    await audit(this.db, req, 'auth.logout');
    res.clearCookie(COOKIE, { path: '/' });
  }

  @Post('logout-all') @HttpCode(200) @UseGuards(AuthGuard)
  async logoutAll(@Req() req: Authed, @Res({ passthrough: true }) res: Response) {
    await this.db.$transaction(async (tx) => {
      await tx.session.updateMany({ where: { userId: req.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.pairingCode.deleteMany({ where: { userId: req.userId } });
      await audit(tx, req, 'auth.logout-all');
    });
    res.clearCookie(COOKIE, { path: '/' });
  }

  // Keeps the current session and ends every other one.
  @Post('password') @HttpCode(200) @UseGuards(AuthGuard)
  async password(@Body() body: unknown, @Req() req: Authed) {
    this.limiter.hit(`password:${req.userId}`, 5);
    const { currentPassword, newPassword } = parse(passwordChange, body);
    const user = await this.db.user.findUniqueOrThrow({ where: { id: req.userId } });
    // 403, not 401: the session is still valid.
    if (!(await matches(currentPassword, user.passwordHash))) throw new ForbiddenException('Wrong password');
    const passwordHash = await hash(newPassword);
    await this.db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: req.userId }, data: { passwordHash } });
      await tx.session.updateMany({ where: { userId: req.userId, id: { not: req.sessionId }, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.pairingCode.deleteMany({ where: { userId: req.userId } });
      await audit(tx, req, 'auth.password-change');
    });
  }
}
