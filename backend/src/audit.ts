import { Prisma } from '@prisma/client';

export function audit(
  db: Prisma.TransactionClient, who: { userId: string; ip?: string }, action: string, deviceId?: string, meta?: Prisma.InputJsonValue,
) {
  return db.auditLog.create({ data: { userId: who.userId, ip: who.ip, action, deviceId, meta } });
}
