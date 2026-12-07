import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.mdx' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

const experiments = defineCollection({
  loader: glob({ base: './src/content/experiments', pattern: '**/*.mdx' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    /** Short label at the right of a row, such as "Game". */
    meta: z.string(),
    /** Link text, such as "Play 33 Traps". */
    cta: z.string(),
    order: z.number(),
    /**
     * When set, the experiment lives elsewhere: lists link here and no page is built.
     * A full URL, or a path on this site for a legacy bundle such as `/employee-sorter/`.
     */
    href: z.string().min(1).optional(),
    repo: z.url().optional(),
    stack: z.array(z.string()).default([]),
    listed: z.boolean().default(true),
    draft: z.boolean().default(false),
  }),
});

export const collections = { blog, experiments };
