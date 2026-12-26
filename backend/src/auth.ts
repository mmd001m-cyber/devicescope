import { Body, CanActivate, ConflictException, Controller, ExecutionContext, ForbiddenException, Get, HttpCode, HttpException, Injectable, OnModuleDestroy, OnModuleInit, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type { Request, Response } from 'express';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { parse } from './common';

// OWASP scrypt profile: N=2^15, r=8, p=3 (32 MiB per hash), 16-byte salt, 64-byte key.
const PARAMS = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const FORMAT = /^scrypt\$32768\$8\$3\$([a-f0-9]{32})\$([a-f0-9]{128})$/;
const derive = (p: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) => scrypt(p, salt, 64, PARAMS, (e, k) => (e ? no(e) : ok(k))));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const COOKIE = 'ds_session';
const TTL = 7 * 86_400_000;
const credentials = z.object({ email: z.string().email().toLowerCase(), password: z.string().min(12).max(128) });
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
  constructor(private db: PrismaClient) {}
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
  constructor(private db: PrismaClient) {}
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
  // In memory: the documented deployment runs exactly one backend container.
  private hits = new Map<string, { n: number; reset: number }>();
  constructor(private db: PrismaClient) {}

  private limit(key: string, max: number) {
    const now = Date.now();
    if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (v.reset < now) this.hits.delete(k);
    let h = this.hits.get(key);
    if (!h || h.reset < now) this.hits.set(key, (h = { n: 0, reset: now + 15 * 60_000 }));
    if (++h.n > max) throw new HttpException('Too many attempts', 429);
  }

  private async start(userId: string, res: Response) {
    const token = randomBytes(32).toString('hex');
    await this.db.session.create({ data: { userId, refreshHash: sha(token), expiresAt: new Date(Date.now() + TTL) } });
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: TTL, path: '/' });
  }

  @Post('register')
  async register(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    csrf(req);
    this.limit(`ip:${req.ip}`, 20);
    if (process.env.ALLOW_REGISTRATION !== 'true') throw new ForbiddenException('Registration is closed');
    const { email, password } = parse(credentials, body);
    if (await this.db.user.findUnique({ where: { email } })) throw new ConflictException('Cannot register');
    const user = await this.db.user.create({ data: { email, passwordHash: await hash(password) } });
    await this.start(user.id, res);
    return { email };
  }

  @Post('login') @HttpCode(200)
  async login(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    csrf(req);
    this.limit(`ip:${req.ip}`, 20);
    const { email, password } = parse(credentials, body);
    this.limit(`email:${email}`, 5);
    const user = await this.db.user.findUnique({ where: { email } });
    if (!(await matches(password, user?.passwordHash)) || !user) throw new UnauthorizedException('Wrong email or password');
    await this.start(user.id, res);
    return { email };
  }

  @Get('me') @UseGuards(AuthGuard)
  me(@Req() req: Authed) {
    return this.db.user.findUnique({ where: { id: req.userId }, select: { email: true, createdAt: true } });
  }

  @Post('logout') @HttpCode(200) @UseGuards(AuthGuard)
  async logout(@Req() req: Authed, @Res({ passthrough: true }) res: Response) {
    await this.db.session.update({ where: { id: req.sessionId }, data: { revokedAt: new Date() } });
    res.clearCookie(COOKIE, { path: '/' });
  }
}
