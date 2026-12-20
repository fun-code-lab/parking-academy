import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    pool: 'threads',
    // One worker per logical CPU starves the longest simulation tests near 5 s.
    maxWorkers: '50%',
    include: ['src/**/*.test.ts'],
  },
});
