import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import 'dotenv/config';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import analyzeHandler from './api/copilot/analyze.js';
import chatHandler from './api/copilot/chat.js';
import domainAuditHandler from './api/domain-audit.js';
import healthHandler from './api/health.js';
import threatFeedsHandler from './api/threat-feeds.js';

const rootDir = import.meta.dirname;

/**
 * Mirrors Vercel Serverless Functions (`/api/*`) inside `vite` and `vite preview`
 * so local static previews have 100% parity with Vercel deployments (zero 404 console errors).
 */
function sentinelCopilotApiPlugin(): Plugin {
  const attachMiddleware = (middlewares: {
    use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void;
  }) => {
    middlewares.use((req, res, next) => {
      const pathname = req.url?.split('?')[0];
      if (pathname === '/api/health') {
        void healthHandler(req, res);
        return;
      }
      if (pathname === '/api/threat-feeds') {
        void threatFeedsHandler(req, res);
        return;
      }
      if (pathname === '/api/domain-audit') {
        void domainAuditHandler(req, res);
        return;
      }
      if (pathname === '/api/copilot/analyze') {
        void analyzeHandler(req, res);
        return;
      }
      if (pathname === '/api/copilot/chat') {
        void chatHandler(req, res);
        return;
      }
      next();
    });
  };

  return {
    name: 'sentinelcore-copilot-api',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), sentinelCopilotApiPlugin()],
    build: {
      chunkSizeWarningLimit: 1200,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'maplibre-globe',
                test: /node_modules[\\/]maplibre-gl/,
              },
              {
                name: 'deckgl-layers',
                test: /node_modules[\\/]@deck\.gl[\\/]layers/,
              },
              {
                name: 'deckgl-core',
                test: /node_modules[\\/]@deck\.gl[\\/](core|mapbox)/,
              },
              {
                name: 'luma-webgl',
                test: /node_modules[\\/](@luma\.gl|@loaders\.gl|@math\.gl)/,
              },
              {
                name: 'three-engine',
                test: /node_modules[\\/]three/,
              },
              {
                name: 'geospatial',
                test: /node_modules[\\/](world-atlas|d3-geo|topojson-client)/,
              },
              {
                name: 'ui-vendor',
                test: /node_modules[\\/](react|react-dom|framer-motion|lucide-react|zustand)/,
              },
            ],
          },
        },
      },
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
