/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

// Astro's Vite config resolves the `@/` alias and the `astro:content` module for tests.
export default getViteConfig({
  test: {
    include: ['src/**/*.test.ts', 'api/src/**/*.test.ts'],
  },
});
