import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import analyzeHandler from './api/copilot/analyze.js';
import chatHandler from './api/copilot/chat.js';
import domainAuditHandler from './api/domain-audit.js';
import healthHandler from './api/health.js';
import threatFeedsHandler from './api/threat-feeds.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (req, res) => {
    await healthHandler(req, res);
  });

  app.get('/api/threat-feeds', async (req, res) => {
    await threatFeedsHandler(req, res);
  });

  app.get('/api/domain-audit', async (req, res) => {
    await domainAuditHandler(req, res);
  });

  app.post('/api/copilot/analyze', async (req, res) => {
    await analyzeHandler(req, res);
  });

  app.post('/api/copilot/chat', async (req, res) => {
    await chatHandler(req, res);
  });

  const isProd =
    process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SentinelCore 3D server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start SentinelCore 3D server:', err);
  process.exit(1);
});
