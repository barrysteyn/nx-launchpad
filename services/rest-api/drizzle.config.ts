import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/schema/*.ts',
  out: './migrations',
  dialect: 'postgresql',
  // Point drizzle-kit at the worker tsconfig so it can resolve `@framework/*`
  // and `@schema/*` path aliases when introspecting schema files.
  tsConfigPath: './tsconfig.worker.json',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
