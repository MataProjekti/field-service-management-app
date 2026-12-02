import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { authRequired, signToken } from '../auth.js';
import { query, queryOne } from '../db/index.js';
import { ApiError, asyncHandler, audit, unauthorized, validate } from '../http.js';
import type { AuthUser, Role } from '../types.js';

export const authRouter = Router();

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
function loginRateLimit(key: string) {
  const now = Date.now();
  const item = loginAttempts.get(key);
  if (!item || item.resetAt < now) {
    loginAttempts.set(key, { count: 1, resetAt: now + 60_000 });
    return;
  }
  item.count += 1;
  if (item.count > 12) {
    throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Previše pokušaja prijave. Sačekajte minut.');
  }
}

const loginSchema = z.object({
  email: z.string().email('Unesite ispravan email.'),
  password: z.string().min(1, 'Unesite lozinku.'),
});

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    loginRateLimit(req.ip ?? 'unknown');
    const data = validate(loginSchema, req.body);
    const email = data.email.trim().toLowerCase();
    const user = await queryOne<{
      id: number;
      company_id: number;
      client_id: number | null;
      email: string;
      password_hash: string;
      full_name: string;
      phone: string | null;
      role: Role;
      active: boolean;
      avatar_color: string;
    }>('SELECT * FROM users WHERE lower(email) = $1', [email]);
    if (!user || !(await bcrypt.compare(data.password, user.password_hash))) {
      throw unauthorized('Pogrešan email ili lozinka.');
    }
    if (!user.active) throw unauthorized('Korisnički nalog je deaktiviran. Kontaktirajte administratora.');
    const company = await queryOne<Record<string, unknown>>('SELECT * FROM companies WHERE id = $1', [
      user.company_id,
    ]);
    const technician = await queryOne<{ id: number }>('SELECT id FROM technicians WHERE user_id = $1', [
      user.id,
    ]);
    const authUser: AuthUser = {
      id: user.id,
      companyId: user.company_id,
      clientId: user.client_id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      technicianId: technician?.id ?? null,
    };
    await query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
    await query(
      `INSERT INTO audit_logs (company_id, actor_id, actor_name, action, entity, entity_id, ip)
       VALUES ($1,$2,$3,'LOGIN','user',$4,$5)`,
      [user.company_id, user.id, user.full_name, String(user.id), req.ip ?? null],
    );
    const token = signToken(authUser);
    res.json({
      token,
      user: {
        ...authUser,
        phone: user.phone,
        avatarColor: user.avatar_color,
      },
      company,
    });
  }),
);

authRouter.get('/me', authRequired, asyncHandler(async (req, res) => {
  const user = req.user!;
  const row = await queryOne<Record<string, unknown>>(
    `SELECT u.id, u.company_id, u.client_id, u.email, u.full_name, u.phone, u.role, u.avatar_color,
            u.last_login_at, u.created_at, c.name AS client_name, t.id AS technician_id
     FROM users u
     LEFT JOIN clients c ON c.id = u.client_id
     LEFT JOIN technicians t ON t.user_id = u.id
     WHERE u.id = $1`,
    [user.id],
  );
  const company = await queryOne<Record<string, unknown>>('SELECT * FROM companies WHERE id = $1', [
    user.companyId,
  ]);
  res.json({ user: row, company });
}));

authRouter.post(
  '/change-password',
  authRequired,
  asyncHandler(async (req, res) => {
    const data = validate(
      z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(6, 'Nova lozinka mora imati najmanje 6 karaktera.'),
      }),
      req.body,
    );
    const user = await queryOne<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [
      req.user!.id,
    ]);
    if (!user || !(await bcrypt.compare(data.currentPassword, user.password_hash))) {
      throw unauthorized('Trenutna lozinka nije ispravna.');
    }
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [
      await bcrypt.hash(data.newPassword, 10),
      req.user!.id,
    ]);
    await audit(req, 'CHANGE_PASSWORD', 'user', req.user!.id);
    res.json({ ok: true });
  }),
);

authRouter.post('/logout', authRequired, asyncHandler(async (req, res) => {
  await audit(req, 'LOGOUT', 'user', req.user!.id);
  res.json({ ok: true });
}));
