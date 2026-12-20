import http from 'http';
import { loadEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { initSocket, closeSocket } from './socket/index.js';

async function startServer() {
  let env;
  try {
    env = loadEnv();
  } catch (err) {
    console.error(`\n[Startup Failed] ${err.message}\n`);
    process.exit(1);
  }

  try {
    await connectDB(env.mongoUri);
  } catch (err) {
    console.error(`\n[Database Connection Failed] Could not connect to MongoDB: ${err.message}\n`);
    process.exit(1);
  }

  const app = createApp({ clientUrl: env.clientUrl });
  const httpServer = http.createServer(app);
  initSocket(httpServer, { clientUrl: env.clientUrl });

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`SmartQueue server running in ${env.nodeEnv} mode on http://0.0.0.0:${env.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    await closeSocket();
    httpServer.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
