import { Inject, Body, Controller, Delete, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Req, UseGuards } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { rename } from './schemas';
import { AuthGuard, Authed } from './auth';
import { parse } from './common';

const select = { id: true, name: true, model: true, androidVersion: true, lastSeenAt: true, lastSyncAt: true, demo: true, demoEndsAt: true } as const;

@Controller('devices')
@UseGuards(AuthGuard)
export class DevicesController {
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}

  // Every query is scoped to the session's user; client-sent user IDs are never read.
  private async own(id: string, userId: string) {
    const d = await this.db.device.findFirst({ where: { id, userId, revokedAt: null }, select });
    if (!d) throw new NotFoundException('Device not found');
    return d;
  }
  @Get() list(@Req() req: Authed) {
    return this.db.device.findMany({ where: { userId: req.userId, revokedAt: null }, select });
  }
  @Get(':id') one(@Param('id', ParseUUIDPipe) id: string, @Req() req: Authed) {
    return this.own(id, req.userId);
  }
  // Ownership is part of the write itself, so there is no check-then-write gap.
  @Patch(':id') async update(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: Authed) {
    const data = parse(rename, body);
    try {
      return await this.db.device.update({ where: { id, userId: req.userId, revokedAt: null }, data, select });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') throw new NotFoundException('Device not found');
      throw e;
    }
  }
  @Delete(':id') async remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: Authed) {
    await this.db.$transaction(async (tx) => {
      const { count } = await tx.device.deleteMany({ where: { id, userId: req.userId, revokedAt: null } });
      if (!count) throw new NotFoundException('Device not found');
      await tx.auditLog.create({ data: { userId: req.userId, deviceId: id, action: 'device.delete' } });
    });
  }
}
