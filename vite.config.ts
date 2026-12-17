import { defineConfig } from 'vitest/config';

// `base: './'` keeps asset paths relative so the build works on any static host.
export default defineConfig({
  base: './',
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
