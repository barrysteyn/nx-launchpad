import { resolve } from 'path';
import { defineConfig } from 'vitest/config';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
  plugins: [cloudflare()],
  resolve: {
    alias: {
      'libs/utils-node': resolve(__dirname, '../../libs/utils/node/src/index.ts'),
      'libs/auth-node': resolve(__dirname, '../../libs/auth/node/src/index.ts'),
      'libs/config-loader-node': resolve(__dirname, '../../libs/config-loader/node/src/cloudflare.ts'),
      '@framework': resolve(__dirname, 'src/framework'),
      '@schema': resolve(__dirname, 'src/schema'),
      '@api': resolve(__dirname, 'src/api'),
    },
  },
  test: {
    environment: 'node',
  },
});
