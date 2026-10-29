import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    pool: 'forks',
    include: ['tests/**/*.test.ts', 'tools/**/tests/**/*.test.ts'],
    testTimeout: 30000
  }
});
