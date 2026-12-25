import { defineConfig } from 'vitest/config';

const host = process.env.TEST_DB_HOST ?? 'localhost:5432';
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: 'test/setup.ts',
    fileParallelism: false,
    testTimeout: 20_000,
    env: {
      OWNER_DATABASE_URL: process.env.TEST_OWNER_DATABASE_URL ?? `postgres://postgres:postgres@${host}/kashf_test`,
      DATABASE_URL: `postgres://kashf_app:test-only@${host}/kashf_test`,
      DATA_KEY: Buffer.alloc(32, 7).toString('base64'), // tests only
    },
  },
});
