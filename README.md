# filipjelic.com

Source of [filipjelic.com](https://filipjelic.com): CV, blog and experiments. A static [Astro](https://astro.build) site, deployed to Cloudflare by GitHub Actions: one Worker serves the static site and the scores API.

## Commands

Node 24 (see `.nvmrc`) and npm. Keep Node 24 up to date (`nvm install 24`): CI installs with the newest Node 24, and its npm can reject a lock file written by an older one.

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Dev server at `http://localhost:4321` |
| `npm run build` | Build the site into `dist/` |
| `npm run preview` | Serve the built site and the scores API together, as deployed, at `http://localhost:8787`. Run after `npm run build` |
| `npm run check` | Type-check Astro and TypeScript files, and the scores API |
| `npm test` | Run the unit tests (Vitest), the API's included |
| `npm run cv:pdf` | Print the built CV page to `dist/filip-jelic-cv.pdf`. Run after `npm run build`. Needs Chromium once: `npx playwright install chromium` |
| `npm run db:migrate:local` | Create or update the scores API's local database |
| `npm run db:migrate` | Apply the database migrations to the production database |
| `npm run deploy` | Build, print the CV PDF and deploy to Cloudflare |

## Layout

| Path | What lives there |
| --- | --- |
| `src/pages/` | One file per route |
| `src/layouts/Base.astro` | The page shell: head, nav, footer, theme |
| `src/components/` | Design-system pieces (`Nav`, `PostItem`, `Role`, `Facts`, ...) |
| `src/styles/` | The design's CSS (`tokens.css`, `components.css`, `site.css`) plus `layout.css`, `extras.css` and the CV's `print.css` |
| `src/data/` | Site copy (`site.ts`) and the CV (`cv.ts`) |
| `src/content/blog/` | Blog posts, one `.mdx` file each |
| `src/content/experiments/` | One `.mdx` file per experiment |
| `src/experiments/` | Code of the experiments that live in this repo, one folder each (`33traps/`) |
| `src/lib/` | Helpers, each with a test beside it |
| `public/` | Copied as-is: favicon, robots.txt, `_headers` (Cloudflare's cache headers for static files), and the old `employee-sorter` and `generator` bundles |
| `scripts/cv-pdf.mjs` | Prints the CV to PDF |
| `api/` | The scores API code and its database migrations. See "Scores API" |
| `wrangler.jsonc` | The Cloudflare Worker: static files, API, database binding |

## Add a post

Create `src/content/blog/<slug>.mdx`. The file name is the URL: `/blog/<slug>/`.

```mdx
---
title: My new post
description: One sentence for lists, RSS and search results.
date: 2026-12-06
tags: [javascript]
draft: true
---

## First section

Text, `inline code` and fenced code blocks with a language (`ts`, `js`, `json`, `sh`, ...).
```

- `draft: true` shows the post in `npm run dev` only. Remove it to publish.
- Use `##` for sections. They make the "On this page" list.
- It is MDX: write `\{` and `\<` for a literal `{` or `<` in text (not needed inside code).

## Add an experiment

Create `src/content/experiments/<slug>.mdx`.

```mdx
---
title: My experiment
description: One sentence about it.
meta: Game              # short label at the right of its row
cta: Play it            # link text in the experiments list
order: 3                # position in lists
stack: [TypeScript]
repo: https://github.com/flipio/my-experiment
# href: https://example.com/  # set when it lives elsewhere: lists link there and no page is built
# listed: false               # keep the page, leave it out of lists
# draft: true                 # dev only
---

Text shown on `/experiments/<slug>/`.
```

An experiment with code in this repo keeps it in `src/experiments/<slug>/` and imports it from its `.mdx` file.

## Scores API

The 33 Traps leaderboard is a small API in `api/`, with a [D1](https://developers.cloudflare.com/d1/) database. It is part of the site's [Cloudflare Worker](https://developers.cloudflare.com/workers/) and answers under `/api` on the site's own address. The site finds it through one build-time variable, `PUBLIC_API_BASE`, which `.env.production` sets to `/api` for every `npm run build`. Without it, as in `npm run dev`, the game still plays, the leaderboard says it is unavailable, and no score is offered.

| Request | What it does |
| --- | --- |
| `GET /api/scores/:game?limit=20&offset=0` | The best scores: `limit` 1 to 50, `offset` rows skipped from the top. The reply has the scores in `data` and the number of all scores in `total` |
| `POST /api/scores/:game` | Stores a score. The body is `{ nickname, moves, durationMs, ticket, turnstileToken }`; the API replays the moves with the game's own rules and computes the score itself |
| `POST /api/tickets/:game` | A ticket for a game that has just started, and the Turnstile widget's site key. The page asks at the game's first move |

Five scores a minute per address at most.

The API answers only pages whose origin is in `ALLOWED_ORIGINS`: `https://filipjelic.com` in production (`wrangler.jsonc`), and `localhost` or `127.0.0.1` on any port in local runs (`.dev.vars`). Everything else gets `403`: other sites, pages on the `workers.dev` address, an address typed into the browser, and requests that do not say where they come from. It tells by the `Origin` header, else `Sec-Fetch-Site: same-origin`, else the origin of the `Referer`. This is not authentication: a program that fakes a browser's headers gets through, and then meets the replay of moves and the rate limit.

Saving a score also needs two things such a program does not have. A game ticket: signed by the Worker, issued at the game's first move, accepted when it is at least 300 ms a move old and at most a day, and good for one score. And a [Turnstile](https://developers.cloudflare.com/turnstile/) token from the widget on the score form, which the API checks with Cloudflare. Reading the leaderboard needs neither. When `TICKET_SECRET`, `TURNSTILE_SECRET` or `TURNSTILE_SITE_KEY` is missing, no score is saved.

| Path | What lives there |
| --- | --- |
| `wrangler.jsonc` | Worker config: name, static files, D1 binding `DB`, allowed origins, Turnstile site key |
| `api/migrations/` | Database schema, applied in order |
| `api/src/index.ts` | Routing, the origin check, CORS, validation, rate limit |
| `api/src/origins.ts` | Which page a request comes from, and whether its origin is allowed |
| `api/src/games.ts` | One entry per game: score order and how to check a submission |
| `api/src/scores.ts` | The database queries |
| `api/src/tickets.ts` | Game tickets: issued signed, read back and checked |
| `api/src/turnstile.ts` | Asks Cloudflare whether a Turnstile token is genuine |
| `src/experiments/33traps/turnstile.ts` | The Turnstile widget on the score form |
| `src/experiments/33traps/engine.ts` | The 33 Traps rules, shared by the game and the API |

Run it locally, no Cloudflare account needed:

```sh
cp .dev.vars.example .dev.vars   # once: the IP_SALT and ticket secrets, the allowed origins and Cloudflare's Turnstile test keys for local runs
npm run db:migrate:local         # once, and after adding a migration
npm run build
npm run preview                  # site and API at http://localhost:8787
```

A `.dev.vars` made before the origin check has no `ALLOWED_ORIGINS`, so local runs get production's list and the API refuses the local pages. One made before the score checks has no `TICKET_SECRET`, `TURNSTILE_SITE_KEY` or `TURNSTILE_SECRET`, so no score can be saved. Add the lines it lacks from `.dev.vars.example`.

To work on the game with hot reload, keep that running and start the dev server against it in another terminal:

```sh
PUBLIC_API_BASE=http://localhost:8787/api npm run dev
```

To keep scores for another game, add its entry to `api/src/games.ts`.

## Deployment

`.github/workflows/deploy.yml` runs on every push to `master`: check, test, build, print the CV PDF, apply the database migrations, deploy the Worker with the contents of `dist/`. `.github/workflows/ci.yml` runs check, test and build on pull requests and other branches. By hand the same is `npm run db:migrate`, then `npm run deploy`.

One-time setup, in order. None of it is needed to build or run locally.

**1. Account and first deploy. The domain is not touched yet.**

1. Create a free Cloudflare account at <https://dash.cloudflare.com/sign-up> and verify the email address.
2. `npx wrangler login`
3. `npx wrangler d1 create filipjelic-api`. Put the `database_id` it prints into `wrangler.jsonc` and commit that. If wrangler offers to edit the config for you, decline; the binding is already there.
4. `npm run db:migrate`
5. `npm run deploy`. The first deploy asks you to choose a `workers.dev` subdomain, then prints the address, `https://filipjelic.<subdomain>.workers.dev`.
6. Cloudflare dashboard, Turnstile: add a widget for the hostname `filipjelic.com`, mode Managed. Put its site key into `TURNSTILE_SITE_KEY` in `wrangler.jsonc`, commit that, and run `npm run deploy` again.
7. Set the three secrets. The last command asks for the widget's secret key: paste it.

   ```sh
   openssl rand -hex 32 | npx wrangler secret put IP_SALT
   openssl rand -hex 32 | npx wrangler secret put TICKET_SECRET
   npx wrangler secret put TURNSTILE_SECRET
   ```

8. Open the `workers.dev` address and check the pages. The leaderboard says it is unavailable there: the API only answers pages on `filipjelic.com`, so saving a score is checked in step 3.

**2. Move the domain's DNS to Cloudflare. The old site keeps answering.**

1. In the Cloudflare dashboard add the domain `filipjelic.com` on the Free plan. Cloudflare imports the existing records: `filipjelic.com`, `www` and `dev`, all pointing at the old server. There are no mail records to carry over.
2. At Loopia: turn DNSSEC off if it is on, then replace the nameservers with the two Cloudflare shows.
3. Wait for Cloudflare's mail that the domain is active. It can take from minutes to a day.

**3. Go live.**

1. Dashboard, the domain, DNS records: delete the records for `filipjelic.com`, `www` and `dev`. The site is unreachable from here until the next step is done, so do them together.
2. Dashboard, Workers & Pages, `filipjelic`, Settings, Domains & Routes: add the custom domain `filipjelic.com`.
3. Send `www` to the main address. DNS records: add an `AAAA` record, name `www`, address `100::`, proxied. Then Rules, Redirect Rules, create a rule: request URL `https://www.*`, target URL `https://${1}`, status 301, preserve the query string.
4. SSL/TLS, Edge Certificates: turn on "Always Use HTTPS".
5. Check `https://filipjelic.com`, that `https://www.filipjelic.com/cv/` lands on `https://filipjelic.com/cv/`, and that a score saves.

**4. Automatic deploys, then merge.**

1. Cloudflare dashboard, API Tokens: create a token from the "Edit Cloudflare Workers" template. If the permission list has no D1 entry, add Account, D1, Edit.
2. GitHub repository, Settings, Secrets and variables, Actions: add secrets `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID` (`npx wrangler whoami` prints it).
3. GitHub repository, Settings, Pages: set the source to "GitHub Actions", so GitHub stops building `master` with Jekyll. Pages cannot be switched off for a repository named `<user>.github.io`; with no workflow publishing to it, `flipio.github.io` answers 404. Other repositories' sites under `flipio.github.io/<repo>/` are not affected.
4. Merge `next` into `master`. The deploy workflow publishes it.

**5. Clean up.** Delete the old server.
