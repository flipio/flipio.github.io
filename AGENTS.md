# filipjelic.com: guide for coding agents

How this project is built, run and deployed, and the rules for changing it. `CLAUDE.md` imports this file, so project knowledge is written here and nowhere else. `README.md` has the step-by-step versions (every command, adding a post, the one-time Cloudflare setup). This file is the map and the rules.

Last reviewed: 2026-12-07.

## What this is

The owner's personal site at <https://filipjelic.com>: home page, CV, blog and experiments. It is a static Astro site plus a small scores API for the 33 Traps game. Both are one Cloudflare Worker, deployed by GitHub Actions on every push to `master`.

## Commands

Node 24 (`.nvmrc`) and npm. Dependencies are pinned to exact versions.

| Command | Use |
| --- | --- |
| `npm run dev` | Astro dev server at `http://localhost:4321`. No API: the game plays, the leaderboard says it is unavailable |
| `npm run check` | Type-check the site (`astro check`) and the API (`tsc -p api/tsconfig.json`) |
| `npm test` | Vitest, site and API |
| `npm run build` | Build into `dist/` |
| `npm run preview` | `wrangler dev`: the built site and the API together, as deployed. Run `npm run build` first |
| `npm run db:migrate:local` | Apply the D1 migrations to the local database |
| `npm run cv:pdf` | Print the built CV page to `dist/filip-jelic-cv.pdf` with Playwright Chromium |

Before handing a change back, run `npm run check`, `npm test` and `npm run build`. There is no separate linter.

**These act on production. Run them only when the owner asks:** `npm run db:migrate`, `npm run deploy`, `npx wrangler deploy`, `npx wrangler secret ...`, and any wrangler command with `--remote`. A push to `master` is a production deploy too.

## Where things live

| Path | What |
| --- | --- |
| `src/pages/` | One file per route. Addresses always end in a slash (`/cv/`, `/blog/<slug>/`) |
| `src/layouts/Base.astro` | The page shell: head, canonical link, nav, footer, theme |
| `src/components/` | The design system's pieces as Astro components |
| `src/styles/` | The design's CSS and the site's additions. See "Conventions" |
| `src/data/site.ts`, `src/data/cv.ts` | Site copy and the CV. Text changes go here, not into pages |
| `src/content/blog/`, `src/content/experiments/` | One `.mdx` file per post or experiment. Schemas in `src/content.config.ts` |
| `src/experiments/<slug>/` | Code of an experiment that lives in this repo: React islands, its CSS, its tests |
| `src/lib/` | Helpers, each with its test beside it. `redirects.ts` is the one list of old addresses |
| `public/` | Copied as-is: favicon, `robots.txt`, `_headers`, and the old `employee-sorter` and `generator` bundles, which are not edited |
| `api/src/` | The scores API, Worker code. `api/migrations/` is the database schema, applied in order |
| `scripts/cv-pdf.mjs` | Prints the CV to PDF |
| `wrangler.jsonc` | The Worker: static files, API entry, database binding, vars |
| `.github/workflows/` | `ci.yml` for pull requests and other branches, `deploy.yml` for `master` |
| `docs/specs/` | One design note per change, `YYYY-MM-DD-<slug>.md` |

## Conventions

- **TypeScript, strict.** `@/` is `src/`. The API has its own `api/tsconfig.json` and shares the game's rules by importing `src/experiments/33traps/engine.ts`, so that file stays free of browser and Astro imports.
- **Static first.** Pages are Astro. React is only for interactive islands (`client:load`) inside experiments.
- **Styles.** `tokens.css`, `components.css` and `site.css` come from the owner's design system ("fj") and are not edited here. Additions go in `layout.css`, `extras.css`, or the experiment's own CSS file. Every colour, space and radius is a token, and classes start with `fj-`. Light and dark are `data-theme` on `<html>`: check both.
- **Tests** sit beside the code as `*.test.ts`. Vitest runs without a DOM, so logic worth testing lives in plain modules (`engine.ts`, `paging.ts`, `token-box.ts`), not inside components. Interface flows are checked in a browser against `npm run preview`.
- **Accessibility.** Buttons that must keep focus use `aria-disabled` and a guard in the handler, not `disabled`. Dialogs are native `<dialog>` opened with `showModal()`. Text that changes on its own sits in an `aria-live` element. Everything works from the keyboard.
- **Comments** are plain sentences that say what and why. Keep them true when the code changes.
- **Old addresses.** A page that moves gets an entry in `src/lib/redirects.ts`. The build writes `dist/_redirects` from it.
- **Commits** look like `feat: ...`, `fix: ...`, `chore: ...`. Do not commit or push unless the owner asks.
- **Specs.** A change starts with a note in `docs/specs/`: request, findings, approach, changes, out of scope, verification, open questions. Commit a spec only when the owner asks.

## Cloudflare: how the site is hosted

Everything is on Cloudflare's free plan, in the owner's account.

**One Worker, `filipjelic`** (`wrangler.jsonc`):

- It serves `dist/` as static files. Static requests do not run Worker code and do not count against the free plan's 100,000 Worker requests a day.
- It runs `api/src/index.ts` for `/api/*` only (`run_worker_first`). Any other path that reaches the Worker goes back to the static files.
- Unknown paths get `dist/404.html`. `/blog` redirects to `/blog/`.
- `dist/_redirects` (old addresses, real 301s) and `public/_headers` (long caching for `/_astro/*`) apply to static files only, never to API replies.
- Observability is on: the Worker's logs are in the Cloudflare dashboard.

**D1 database `filipjelic-api`**, binding `DB`. A schema change is a new numbered file in `api/migrations/`. The deploy applies migrations before it deploys the code, so a migration must also work with the code that is live at that moment.

**The Worker's settings**

| Name | Kind | Set in | What |
| --- | --- | --- | --- |
| `ALLOWED_ORIGINS` | var | `wrangler.jsonc` | The page origins the API answers. Production: `https://filipjelic.com` only |
| `TURNSTILE_SITE_KEY` | var | `wrangler.jsonc` | The Turnstile widget's public key |
| `IP_SALT` | secret | `wrangler secret put` | Salts the address hash the rate limit uses |
| `TICKET_SECRET` | secret | `wrangler secret put` | Signs game tickets |
| `TURNSTILE_SECRET` | secret | `wrangler secret put` | The Turnstile widget's secret key |

Local runs take all five from `.dev.vars`, which is git-ignored. Its template is `.dev.vars.example`, with Cloudflare's published Turnstile test keys. Never print `.dev.vars`, and never put a secret, the account id or the account's `workers.dev` address in a file: this repository is public.

**Set up once by hand in the Cloudflare dashboard.** None of this is in the repository, so a deploy does not change it.

- The domain `filipjelic.com` is a zone on Cloudflare. The registrar (Loopia) points the nameservers there. The domain has no mail.
- `filipjelic.com` is attached to the Worker as a custom domain. `wrangler.jsonc` has no `routes` on purpose.
- `www.filipjelic.com` redirects to the bare domain: a proxied `AAAA` record for `www` to `100::`, and a redirect rule with status 301 that keeps the query string.
- "Always Use HTTPS" is on.
- A Turnstile widget for the hostname `filipjelic.com`. Its site key is in `wrangler.jsonc`; its secret key is the `TURNSTILE_SECRET` secret.
- An API token for GitHub Actions that can deploy Workers and edit D1.

The Worker also answers on its `workers.dev` address. The pages work there; the API refuses them.

**Deploys.** `.github/workflows/deploy.yml` runs on every push to `master`: check, test, build, print the CV PDF, apply the database migrations, `wrangler deploy`. It uses the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. `ci.yml` runs check, test and build on pull requests and other branches. After a deploy, look at the live site. `README.md`, "Deployment", has the one-time setup in order.

## Scores API rules

The request table is in `README.md`, "Scores API". These are the rules a change must keep.

- **Only the site's own pages are answered.** Every `/api` request must come from an origin in `ALLOWED_ORIGINS`, told by the `Origin` header, else `Sec-Fetch-Site: same-origin`, else the `Referer`. Everything else gets `403`. Code: `api/src/origins.ts`.
- **The page never sends a score.** It sends the moves; the API replays them with the game's own rules and computes the score. Code: `api/src/games.ts`, one entry per game.
- **Saving needs a game ticket and a Turnstile token.** The page gets a signed ticket at a game's first move (`POST /api/tickets/:game`). A save is refused when the ticket is forged, already used, older than a day, or younger than 300 ms a move. The Turnstile token is checked with Cloudflare last, because a token validates once. Code: `api/src/tickets.ts`, `api/src/turnstile.ts`, and `src/experiments/33traps/turnstile.ts` for the widget.
- **Closed when not set up.** If `TICKET_SECRET`, `TURNSTILE_SECRET` or `TURNSTILE_SITE_KEY` is missing, nothing is saved.
- **Five scores a minute** per address hash.
- **Reads.** `GET /api/scores/:game?limit=&offset=` returns `{ data, total }`. The page shows the top 10 and pages the rest in a dialog.
- The site finds the API through `PUBLIC_API_BASE`, which `.env.production` sets to `/api` for every build. `npm run dev` has none.

This is not authentication. A real browser on the site that is driven by automation can still save a score, and the game's duration still comes from the page.

## Running the Worker locally

`cp .dev.vars.example .dev.vars` once, then `npm run db:migrate:local`, `npm run build`, and `npm run preview` (port 8787) or `npx wrangler dev --port <port> --ip 127.0.0.1`.

- Run one `wrangler dev` at a time. Two collide even on different ports.
- Stop it by its command, `pkill -f 'wrangler dev --port <port>'`. Killing the process that holds the port leaves wrangler running.
- `--env-file <file>` makes wrangler ignore `.dev.vars`, so that file must hold every value. It is the way to try Cloudflare's other Turnstile test keys. Keep such files outside the repository.
- `npx wrangler d1 execute DB --local --command "..."` reads and changes the local database while the server runs. Leave the database as you found it.
- A game cannot be saved sooner than 300 ms a move after its first move, so a scripted browser test waits before it submits.
- Cloudflare's "passes" Turnstile test secret accepts any token. Use the "fails" test secret to see a refusal.

## GitHub

- The repository is `flipio/flipio.github.io`, default branch `master`. The name is historical: the site used to be GitHub Pages.
- GitHub Pages cannot be switched off for a repository with this name. Its source is set to "GitHub Actions" and no workflow publishes to it, so `https://flipio.github.io/` is a 404. That is the owner's choice (2026-12-07). Leave it.
- The owner's other repositories publish their own sites under `flipio.github.io/<repo>/`. They do not depend on this repository. The experiments list links to one of them.

## Keeping this file current

This file says how things are, not how they were. In the same change that alters any of it (a command, where something lives, a convention, an API rule, a setting, the deploy), update this file, and `README.md` where it says the same thing. When something is set up by hand in a dashboard, add it to the lists above with what it is for. Remove what no longer holds, and move the "Last reviewed" date.
