import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { connectDB, disconnectDB } from './db.js';
import { seedInitialData } from './utils/seed.js';
import { wsHub } from './services/wsHub.js';
import { simulator } from './services/simulator.js';
import authRoutes from './routes/auth.js';
import matchesRoutes from './routes/matches.js';
import predictionsRoutes from './routes/predictions.js';
import chatRoutes from './routes/chat.js';
import askRoutes from './routes/ask.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Required health contract
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'krikbuzz-live',
      uptimeSec: Math.round(process.uptime()),
      wsClients: wsHub.getClientCount(),
      redisEnabled: wsHub.redisReady,
      ts: new Date().toISOString(),
    });
  });

  // API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/matches', matchesRoutes);
  app.use('/api/matches/:id', predictionsRoutes);
  app.use('/api/matches/:id', chatRoutes);
  app.use('/api/matches/:id', askRoutes);

  // Serve built React frontend in production if present
  const clientDist = path.resolve(__dirname, '../../frontend/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  // Fallback 404 for unknown API routes
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global error handler
  app.use((err, _req, res, _next) => {
    console.error('[Server error]', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

export async function startServer({
  port = config.port,
  mongoUri = config.mongoUri,
  enableSimulator = config.simulatorEnabled,
} = {}) {
  await connectDB(mongoUri);
  await seedInitialData();

  const app = createApp();
  const server = http.createServer(app);
  await wsHub.attach(server);

  await new Promise((resolve) => {
    server.listen(port, resolve);
  });

  const actualPort = server.address().port;
  console.log(`✓ Krikbuzz Live API & WebSocket server listening on http://localhost:${actualPort}`);
  console.log(`  WS endpoint: ws://localhost:${actualPort}/ws?matchId=demo&since=0`);

  if (enableSimulator) {
    simulator.start();
  }

  async function stop() {
    simulator.stop();
    await wsHub.close();
    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  }

  return { app, server, port: actualPort, stop };
}

// Start automatically when executed directly
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start Krikbuzz Live server:', err);
    process.exit(1);
  });

  const shutdown = async () => {
    console.log('\nShutting down Krikbuzz Live...');
    simulator.stop();
    await wsHub.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
