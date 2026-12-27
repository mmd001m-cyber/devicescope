import { Prisma } from '@prisma/client';

// Every transaction that changes what a device may send takes this row lock first, so it
// runs either fully before or fully after a sync. NO KEY UPDATE still lets child rows be inserted.
export async function lockDevice(tx: Prisma.TransactionClient, deviceId: string) {
  await tx.$queryRaw`SELECT 1 FROM devices WHERE id = ${deviceId}::uuid FOR NO KEY UPDATE`;
}
