import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().optional(),
  DATABASE_NAME: z.string().default('carrpool_db'),
  ALLOWED_EMAIL_DOMAINS: z.string().default('uitu.edu.pk'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().default(30),
  USE_MEMORY_DB: z.enum(['true', 'false']).default('false'),
  SEED_ON_START: z.enum(['true', 'false']).default('false'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const i of parsed.error.issues) console.error(` - ${i.path.join('.')}: ${i.message}`);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  allowedDomains: parsed.data.ALLOWED_EMAIL_DOMAINS.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean),
  isProd: parsed.data.NODE_ENV === 'production',
};
