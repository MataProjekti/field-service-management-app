import 'dotenv/config';
import path from 'node:path';

const root = process.cwd();

export const config = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: process.env.JWT_SECRET ?? 'planservis247-local-development-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '12h',
  dbPath: process.env.DB_PATH ?? path.join(root, 'data', 'pgdata'),
  uploadDir: process.env.UPLOAD_DIR ?? path.join(root, 'uploads'),
  appUrl: process.env.APP_URL ?? 'http://localhost:4000',
  isProduction: process.env.NODE_ENV === 'production',
  redisUrl: process.env.REDIS_URL ?? '',
  s3Bucket: process.env.S3_BUCKET ?? '',
};
