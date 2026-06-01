import { resolve } from 'path';
import { defineConfig } from 'vitest/config';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
  plugins: [cloudflare()],
  // Local dev only — pinned so the dev URL is deterministic. `strictPort: true`
  // makes Vite fail loudly if the port is taken (no silent auto-bump to 5175,
  // 5176, …). Has no effect on staging/production — those deploy through
  // wrangler, never through vite.
  server: { port: 5174, strictPort: true },
  resolve: {
    alias: {
      'libs/utils-node': resolve(
        __dirname,
        '../../libs/utils/node/src/index.ts',
      ),
      'libs/auth': resolve(__dirname, '../../libs/auth/src'),
      'libs/config-loader-node': resolve(
        __dirname,
        '../../libs/config-loader/node/src/cloudflare.ts',
      ),
      '@framework': resolve(__dirname, 'framework'),
      '@schema': resolve(__dirname, 'src/schema'),
      '@api': resolve(__dirname, 'src/api'),
    },
  },
  test: {
    environment: 'node',
  },
});
