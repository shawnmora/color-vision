import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/color-vision/',
  build: { target: 'es2020' },
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
