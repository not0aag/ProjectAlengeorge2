import { z } from 'zod';
import { ENVIRONMENTS, LOG_LEVELS } from './types.js';

export const booleanish = z.union([
  z.boolean(),
  z
    .string()
    .transform((value) => value.trim().toLowerCase())
    .pipe(z.enum(['true', 'false', '1', '0', 'yes', 'no', 'on', 'off']))
    .transform((value) => ['true', '1', 'yes', 'on'].includes(value)),
]);

export const portSchema = z.coerce.number().int().min(1).max(65535);

export const appConfigSchema = z.object({
  app: z
    .object({
      name: z.string().min(1).default('ProjectAlengeorge2'),
      environment: z.enum(ENVIRONMENTS).default('development'),
      version: z.string().min(1).default('1.0.0'),
    })
    .default({
      name: 'ProjectAlengeorge2',
      environment: 'development',
      version: '1.0.0',
    }),
  server: z
    .object({
      host: z.string().min(1).default('127.0.0.1'),
      port: portSchema.default(3000),
    })
    .default({
      host: '127.0.0.1',
      port: 3000,
    }),
  log: z
    .object({
      level: z.enum(LOG_LEVELS).default('info'),
      pretty: booleanish.default(true),
    })
    .default({
      level: 'info',
      pretty: true,
    }),
  database: z
    .object({
      url: z.string().min(1).default('postgres://localhost:5432/app'),
      poolSize: z.coerce.number().int().positive().default(10),
      password: z.string().optional(),
    })
    .default({
      url: 'postgres://localhost:5432/app',
      poolSize: 10,
    }),
  features: z
    .object({
      hotReload: booleanish.default(false),
      metrics: booleanish.default(false),
    })
    .default({
      hotReload: false,
      metrics: false,
    }),
  secrets: z
    .object({
      apiKey: z.string().optional(),
      jwtSecret: z.string().optional(),
    })
    .default({}),
});

export type AppConfig = z.infer<typeof appConfigSchema>;

export const defaultConfig: AppConfig = appConfigSchema.parse({});
