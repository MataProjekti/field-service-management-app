import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { queryOne } from './db/index.js';
import { forbidden, unauthorized } from './http.js';
import type { AuthUser, Role } from './types.js';

interface TokenPayload {
  sub: number;
  role: Role;
  companyId: number;
  clientId: number | null;
}

export function signToken(user: AuthUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    companyId: user.companyId,
    clientId: user.clientId,
  };
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export async function authRequired(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw unauthorized();
    const token = header.slice(7);
    let payload: TokenPayload;
    try {
      payload = jwt.verify(token, config.jwtSecret) as unknown as TokenPayload;
    } catch {
      throw unauthorized('Sesija je istekla. Prijavite se ponovo.');
    }
    const user = await queryOne<{
      id: number;
      company_id: number;
      client_id: number | null;
      email: string;
      full_name: string;
      role: Role;
      active: boolean;
    }>(
      `SELECT id, company_id, client_id, email, full_name, role, active
       FROM users WHERE id = $1`,
      [payload.sub],
    );
    if (!user || !user.active) throw unauthorized('Korisnički nalog više nije aktivan.');
    const technician = await queryOne<{ id: number }>(
      'SELECT id FROM technicians WHERE user_id = $1 LIMIT 1',
      [user.id],
    );
    req.user = {
      id: user.id,
      companyId: user.company_id,
      clientId: user.client_id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      technicianId: technician?.id ?? null,
    };
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}

export const staffOnly = requireRole('ADMIN', 'DISPATCHER');
export const adminOnly = requireRole('ADMIN');
