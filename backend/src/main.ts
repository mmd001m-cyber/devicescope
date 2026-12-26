import { createApp } from './app';

async function main() {
  const { app } = await createApp();
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 4000), process.env.HOST ?? '0.0.0.0');
}
main().catch((e) => {
  console.error(`Startup failed: ${(e as Error)?.name}`);
  process.exit(1);
});
