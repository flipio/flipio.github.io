import { writeFile } from 'node:fs/promises';
import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { redirects, toRedirectsFile } from './src/lib/redirects';
import rehypeFj from './src/lib/rehype-fj';

export default defineConfig({
  site: 'https://filipjelic.com',
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
  },
  integrations: [
    mdx(),
    sitemap(),
    react(),
    {
      name: 'fj:cloudflare-redirects',
      hooks: {
        // Cloudflare answers these with HTTP 301 before it looks at files.
        'astro:build:done': async ({ dir }) => {
          await writeFile(new URL('_redirects', dir), toRedirectsFile(redirects));
        },
      },
    },
  ],
  markdown: {
    // Prism writes `.token.*` class names, which the design's code block styles target.
    // It runs before the processor's rehype plugins, so `rehypeFj` sees highlighted blocks.
    syntaxHighlight: 'prism',
    // Rehype plugins need the unified processor; Astro 7's default (Sätteri) does not run them.
    processor: unified({ rehypePlugins: [rehypeFj] }),
  },
  redirects: redirects,
});
