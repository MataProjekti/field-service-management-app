import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodSchema } from 'zod';
import { query } from './db/index.js';
import type { AuthUser } from './types.js';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Niste prijavljeni.') =>
  new ApiError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'Nemate dozvolu za ovu akciju.') =>
  new ApiError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Zapis nije pronađen.') =>
  new ApiError(404, 'NOT_FOUND', message);
export const conflict = (message: string) => new ApiError(409, 'CONFLICT', message);

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function validate<T>(schema: ZodSchema<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw badRequest(
      'Podaci nisu ispravni. Proverite obavezna polja.',
      result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data;
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({
      error: { code: error.code, message: error.message, details: error.details },
    });
  }
  if (error instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Podaci nisu ispravni.',
        details: error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
      },
    });
  }
  const err = error as Error & { code?: string };
  if (err?.code === '23505' || err?.message?.includes('duplicate key')) {
    return res.status(409).json({
      error: { code: 'CONFLICT', message: 'Zapis sa tim podacima već postoji.' },
    });
  }
  console.error(`[api] ${req.method} ${req.originalUrl}`, error);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Došlo je do neočekivane greške. Pokušajte ponovo.',
    },
  });
}

export async function audit(
  req: Request,
  action: string,
  entity: string,
  entityId: string | number | null,
  details?: unknown,
) {
  const user: AuthUser | undefined = req.user;
  try {
    await query(
      `INSERT INTO audit_logs (company_id, actor_id, actor_name, action, entity, entity_id, details, ip)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        user?.companyId ?? null,
        user?.id ?? null,
        user?.fullName ?? 'Sistem',
        action,
        entity,
        entityId === null ? null : String(entityId),
        details ? JSON.stringify(details) : null,
        req.ip ?? null,
      ],
    );
  } catch (error) {
    console.error('[audit] failed', error);
  }
}

export function notify(
  companyId: number,
  userId: number | null,
  title: string,
  message: string,
  type = 'INFO',
  link?: string,
) {
  return query(
    `INSERT INTO notifications (company_id, user_id, type, title, message, link)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [companyId, userId, type, title, message, link ?? null],
  );
}

export function pagination(req: Request, defaultLimit = 50) {
  const limit = Math.min(Math.max(Number(req.query.limit) || defaultLimit, 1), 200);
  const page = Math.max(Number(req.query.page) || 1, 1);
  return { limit, page, offset: (page - 1) * limit };
}

export function camelize(input: unknown): unknown {
  if (Array.isArray(input)) return input.map(camelize);
  if (input && typeof input === 'object' && !(input instanceof Date)) {
    const output: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      const camel = key.replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
      output[camel] = camelize(value);
    }
    return output;
  }
  return input;
}

export function parseId(value: string | undefined, name = 'ID'): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest(`Neispravan ${name}.`);
  return id;
}

