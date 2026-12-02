import { Router } from 'express';
import { z } from 'zod';
import { queryOne } from '../db/index.js';
import { asyncHandler, notify, validate } from '../http.js';
import { PLANS } from '../plans.js';

export const publicRouter = Router();

publicRouter.get('/plans', (_req, res) => {
  res.json({ plans: PLANS });
});

publicRouter.get('/health', asyncHandler(async (_req, res) => {
  const row = await queryOne<{ now: string }>('SELECT now()');
  res.json({ status: 'ok', database: 'postgres', time: row?.now });
}));

publicRouter.post(
  '/demo-requests',
  asyncHandler(async (req, res) => {
    const data = validate(
      z.object({
        name: z.string().min(2, 'Unesite ime i prezime.'),
        email: z.string().email('Unesite ispravan email.'),
        company: z.string().min(2, 'Unesite naziv firme.'),
        phone: z.string().optional().default(''),
        teamSize: z.string().optional().default(''),
        plan: z.enum(['STARTER', 'PROFESSIONAL', 'BUSINESS']).optional().default('PROFESSIONAL'),
        message: z.string().max(2000).optional().default(''),
      }),
      req.body,
    );
    const row = await queryOne<{ id: number }>(
      `INSERT INTO demo_requests (name, email, company, phone, team_size, plan, message)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [data.name, data.email.toLowerCase(), data.company, data.phone, data.teamSize, data.plan, data.message],
    );
    const admin = await queryOne<{ id: number; company_id: number }>(
      `SELECT id, company_id FROM users WHERE role = 'ADMIN' AND active = true ORDER BY id LIMIT 1`,
    );
    if (admin) {
      await notify(
        admin.company_id,
        admin.id,
        'LEAD',
        'Novi zahtev za demo',
        `${data.name} iz firme ${data.company} je zatražio demo (${data.plan}).`,
        '/app/pretplata',
      );
    }
    res.status(201).json({
      id: row?.id,
      message: 'Hvala! Zahtev je primljen. Kontaktiraćemo vas u roku od jednog radnog dana.',
    });
  }),
);
