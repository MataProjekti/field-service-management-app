import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { authRequired } from './auth.js';
import { camelize, errorHandler } from './http.js';
import { authRouter } from './routes/auth.js';
import { publicRouter } from './routes/public.js';
import { dashboardRouter } from './routes/dashboard.js';
import { clientsRouter, equipmentRouter, locationsRouter } from './routes/clients.js';
import { techniciansRouter } from './routes/technicians.js';
import { workOrdersRouter } from './routes/workOrders.js';
import { invoicesRouter } from './routes/invoices.js';
import { reportsRouter } from './routes/reports.js';
import { adminRouter } from './routes/admin.js';
import { portalRouter } from './routes/portal.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:') ||
          origin === config.appUrl
        ) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '12mb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const originalJson = res.json.bind(res);
    res.json = (body: unknown) => originalJson(camelize(body));
    next();
  });

  fs.mkdirSync(path.resolve(config.uploadDir), { recursive: true });
  app.use('/uploads', express.static(path.resolve(config.uploadDir), { maxAge: '7d' }));

  app.use('/api/public', publicRouter);
  app.use('/api/auth', authRouter);

  app.use('/api/dashboard', authRequired, dashboardRouter);
  app.use('/api/clients', authRequired, clientsRouter);
  app.use('/api/locations', authRequired, locationsRouter);
  app.use('/api/equipment', authRequired, equipmentRouter);
  app.use('/api/technicians', authRequired, techniciansRouter);
  app.use('/api/work-orders', authRequired, workOrdersRouter);
  app.use('/api/invoices', authRequired, invoicesRouter);
  app.use('/api/reports', authRequired, reportsRouter);
  app.use('/api/portal', authRequired, portalRouter);
  app.use('/api', authRequired, adminRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API ruta ne postoji.' } });
  });

  const frontendCandidates = [
    path.resolve(process.cwd(), '../frontend/dist'),
    path.resolve(process.cwd(), 'frontend/dist'),
    path.resolve(process.cwd(), 'dist-frontend'),
  ];
  const frontendDir = frontendCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));
  if (frontendDir) {
    app.use(express.static(frontendDir, { maxAge: '1h', index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
      res.sendFile(path.join(frontendDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
