import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';
import { closePool } from './db/pool.js';
import { seedDatabase } from './db/seed.js';
import { pubsub } from './services/pubsubService.js';
import { simulator } from './services/simulatorService.js';
import { wsHub } from './ws/hub.js';

async function bootstrap(): Promise<void> {
  console.log(`[krikbuzz] Booting instance ${config.instanceId}...`);

  await seedDatabase();
  await pubsub.init();

  const app = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  server.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[krikbuzz] HTTP & WebSocket server (${config.instanceId}) listening on 0.0.0.0:${config.port}`,
    );
    simulator.start();
  });

  const shutdown = async (signal: string) => {
    console.log(`[krikbuzz] Received ${signal}, shutting down gracefully...`);
    simulator.stop();
    await wsHub.close();
    await pubsub.close();
    server.close(() => {
      void closePool().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[krikbuzz] Fatal startup error:', err);
  process.exit(1);
});
