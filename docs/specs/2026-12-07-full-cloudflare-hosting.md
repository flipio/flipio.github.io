# Full Cloudflare hosting: one Worker serves the site and the scores API

Supersedes the hosting and deployment parts of `docs/specs/2026-12-06-site-rebuild-stack-and-deployment.md` (its "Site hosting" decision, "Workflows", "Workflow and docs" and "Deployment" sections). Everything else in that spec stands.

## Request

> lets go full hosting + scores cloudflare

Context: the earlier spec built the site for GitHub Pages with the scores API as a standalone Cloudflare Worker, and named "everything on Cloudflare" as the possible later setup. The owner has now chosen it.

## Findings

Branch `next`, nothing committed. All paths below are relative to the repo root.

### What is built today

- `api/wrangler.jsonc`: Worker `filipjelic-api`, `main: "src/index.ts"`, D1 binding `DB` (database name `filipjelic-api`, `migrations_dir: "migrations"`; the owner replaced the placeholder `database_id` with the real one while this spec was being written, and review carried it into the new config), `vars.ALLOWED_ORIGINS` = `https://filipjelic.com,https://www.filipjelic.com,https://flipio.github.io,http://localhost:*,http://127.0.0.1:*`.
- `api/src/index.ts`: the `fetch` handler. `gameFromPath` strips an optional leading `/api`, so both `/scores/:game` and `/api/scores/:game` answer. A request with an `Origin` outside the allow-list is still served; it only gets no `Access-Control-Allow-Origin`. So same-origin calls work whatever the list says.
- `src/experiments/33traps/api.ts`: reads `import.meta.env.PUBLIC_API_BASE`, trims trailing slashes, and calls `${base}/scores/33traps`. A relative base such as `/api` works as it is. Without the variable `apiConfigured` is false and no submit form is shown.
- `package.json` scripts: `preview` = `astro preview`; `api:dev`, `api:deploy`, `api:migrate:local`, `api:migrate` all pass `--config api/wrangler.jsonc`.
- `.github/workflows/deploy.yml`: job `build` (check, test, build with `PUBLIC_API_BASE` from a repository variable, CV PDF, upload Pages artifact), job `deploy` (GitHub Pages), job `api` (off unless `API_DEPLOY_ENABLED` is `true`).
- `astro.config.ts`: `site: 'https://filipjelic.com'`, `trailingSlash: 'always'`, `build.format: 'directory'`, seven entries under `redirects`. In a static build these become HTML pages with a meta refresh.
- `public/.nojekyll`: only GitHub Pages reads it.
- `scripts/cv-pdf.mjs` starts Astro's preview server from code. It does not use the `preview` npm script.
- `.gitignore` ignores `.wrangler/`, `.dev.vars` and `.env`. A file named `.env.production` is not ignored.
- The built site is 76 files, 4.7 MB, largest file well under 5 MB.

### The domain today (looked up 2026-12-07)

- Nameservers: `ns1.loopia.se`, `ns2.loopia.se`.
- `filipjelic.com`, `www.filipjelic.com` and `dev.filipjelic.com`: A records to `46.101.242.246`, the old server (nginx). The apex redirects to `www`; `www` serves the old site.
- No MX and no TXT records. There is no mail on the domain, so moving the nameservers cannot break mail.
- `https://flipio.github.io` serves the old Jekyll site from `master`.

### Cloudflare facts checked on 2026-12-07

From the current docs and the installed wrangler 4.171.0, and tried locally with `wrangler dev` against a copy of `dist/`:

- A Worker can serve a folder of static files (`assets.directory`) and run code for chosen paths (`assets.run_worker_first: ["/api/*"]`). Requests for static files do not run the Worker: "Requests to static assets are free and unlimited." Worker requests are limited to 100,000 a day on the free plan.
- Tried locally with `html_handling: "auto-trailing-slash"` and `not_found_handling: "404-page"`: `/blog/` 200; `/blog` 307 to `/blog/`; an unknown path gets `404` with `dist/404.html`; `/api/...` runs the Worker; `/api` and `/scores/33traps` get the 404 page. A file `x.html` is served at `/x` and `/x.html` redirects there with 307.
- The docs say an unmatched request can reach the Worker when one is present. Locally the 404 page was always served without the Worker. The Worker must handle both: for any path outside `/api` it returns `env.ASSETS.fetch(request)`.
- `_redirects` in the assets folder gives real HTTP redirects and wins over a file at the same path. Default status is 302, so each line states 301. A rule for `/resume/` does not match `/resume`. `_headers` sets headers on static files; the default is `Cache-Control: public, max-age=0, must-revalidate`. Neither file applies to Worker responses, and neither is served as a file.
- `wrangler dev` refuses to start when `assets.directory` does not exist.
- Free plan limits: 20,000 files per Worker version, 25 MiB per file.
- `workers_dev` defaults to `true` only when the config has no `routes`.
- Custom domains: the zone must be active on Cloudflare. A custom domain cannot be created on a hostname that already has a DNS record managed elsewhere in the zone; the record is deleted first.
- `wrangler deploy` publishes custom domains only when the config lists them, and compares routes with the remote config only when the config lists them. A custom domain attached in the dashboard is left alone by deploys from a config without `routes`.
- `wrangler d1 migrations apply` asks for confirmation; in a non-interactive run wrangler answers yes.
- Cloudflare's recipe for `www` to apex: a proxied `AAAA` record for `www` pointing to `100::`, and a redirect rule from `https://www.*` to `https://${1}`, status 301, query string preserved.
- Moving a domain in: add the domain, review the imported records, turn DNSSEC off at the registrar if it is on, switch the nameservers.

## Approach

**One Worker for everything.** A root `wrangler.jsonc` describes a Worker named `filipjelic`. It uploads `dist/` as static files and runs `api/src/index.ts` for `/api/*`. The site and the API share an origin, so production needs no CORS and no API address: the site is built with `PUBLIC_API_BASE=/api`.

**Static files do not run the Worker.** `run_worker_first` lists only `/api/*`. Page views cost nothing against the daily Worker limit; only leaderboard reads and score posts do.

**The API lives only under `/api`.** On a shared origin `/scores/...` belongs to the site. The unprefixed form is removed.

**`PUBLIC_API_BASE` stays, set by a committed `.env.production`.** Astro reads that file on `astro build` only. Every production build gets `/api` with no workflow variable to forget. `npm run dev` leaves it unset, as today, unless the developer passes it.

**GitHub Actions stays the deployer.** The build needs Playwright Chromium for the CV PDF, which already works there. The workflow ends with `wrangler deploy` in place of the Pages actions. Rejected: Cloudflare's own Git builds, because the Chromium system packages are not known to install there.

**The custom domain is attached once in the dashboard, not listed in the config.** This gives a two-step go-live: the first deploy lands on the `workers.dev` address and can be checked there, and the domain moves when the owner attaches it. Deploys from CI then only upload code and files, so the CI token needs no zone permissions. Rejected: `routes` with `custom_domain: true` in the config. It needs the zone active before the first deploy, takes the domain on that first deploy, and adds permissions and failure cases to every CI run that cannot be tested from here.

**`www` redirects to the apex by a Cloudflare redirect rule.** Rejected: redirecting in the Worker, which would need the Worker to run first for every request and put all page views under the daily limit.

**Real 301s for the old URLs.** The redirect list stays in one place. `astro.config.ts` keeps feeding it to Astro (dev server, and the HTML fallback pages), and a small integration writes the same list to `dist/_redirects` after the build.

**Long caching for hashed files.** `public/_headers` marks `/_astro/*` immutable. File names there contain a content hash.

**Local preview is the Worker.** `npm run preview` becomes `wrangler dev`: the built site and the API on one port, as deployed. `api:dev` goes away, since it would be the same command.

## Changes

### `wrangler.jsonc` (new, repo root)

Replaces `api/wrangler.jsonc`.

```jsonc
// The site's Cloudflare Worker: the built site in dist/ as static files, and the scores API under /api.
// See README.md, "Scores API" and "Deployment".
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "filipjelic",
  "main": "api/src/index.ts",
  "compatibility_date": "2026-12-01",
  "observability": {
    "enabled": true
  },
  "assets": {
    // `npm run build` writes this folder. Wrangler will not start without it.
    "directory": "dist",
    "binding": "ASSETS",
    "html_handling": "auto-trailing-slash",
    "not_found_handling": "404-page",
    // Only the API runs Worker code. Everything else is served as a static file.
    "run_worker_first": ["/api/*"]
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "filipjelic-api",
      // The id printed by `npx wrangler d1 create filipjelic-api`. It is an address, not a secret.
      "database_id": "8b662049-74a5-4ad3-9362-97dcdaf7ac94",
      "migrations_dir": "api/migrations"
    }
  ],
  "vars": {
    // Other origins allowed to call the API from a browser, comma-separated. The site itself is same-origin
    // and needs no entry. An entry ending in `:*` allows that scheme and host on any port (the local dev server).
    "ALLOWED_ORIGINS": "http://localhost:*,http://127.0.0.1:*"
  }
  // No `routes`: filipjelic.com is attached to this Worker once in the Cloudflare dashboard (README, "Deployment"),
  // and deploys leave it alone. The Worker also answers on its workers.dev address.
  // Secret, not set here: IP_SALT (`npx wrangler secret put IP_SALT`). For local runs copy .dev.vars.example to .dev.vars.
}
```

### Remove

- `api/wrangler.jsonc`.
- `api/.dev.vars.example`: moved to `.dev.vars.example` in the repo root, same content (`IP_SALT=change-me`). Wrangler reads `.dev.vars` beside its config.
- `api/.wrangler/`: local state of the old config, ignored by git. Delete it. Do not delete or move a real `api/.dev.vars` if one exists; tell me instead.
- `public/.nojekyll`.

### `api/src/index.ts`

- Header comment: `// Scores API: GET and POST /api/scores/:game. Every other path is the static site's.`
- `Env` gains `ASSETS: Fetcher`, with a doc comment: the static site in `dist/`.
- `SCORES_PATH` becomes `/^\/api\/scores\/([^/]+)\/?$/`. `gameFromPath` no longer strips a prefix; it is the regex match alone. Update its comment.
- In the exported `fetch`, before anything else: when the path is not `/api` and does not start with `/api/`, return `env.ASSETS.fetch(request)` unchanged (no CORS headers, no JSON). Paths under `/api` are handled as today.
- Nothing else changes: CORS, limits, validation, rate limit and responses stay as they are.

### `api/src/index.test.ts` (new)

Vitest, calling the default export's `fetch` with a stub `Env` (`ASSETS.fetch` a spy that returns a marker response; `DB` unused in these cases):

- `/blog/nope/` and `/scores/33traps` (no prefix) are passed to `ASSETS.fetch` with the same request, and its response is returned as is.
- `/api/nope` answers `404` JSON `{ error: 'Not found.' }` and does not call `ASSETS.fetch`.
- `GET /api/scores/unknown-game` answers `404` JSON `{ error: 'Unknown game.' }`.
- `OPTIONS /api/scores/33traps` with `Origin: http://localhost:4321` and `ALLOWED_ORIGINS` set answers `204` with `Access-Control-Allow-Origin` equal to that origin.
- `DELETE /api/scores/33traps` answers `405` with an `Allow` header.

It must pass `tsc -p api/tsconfig.json --noEmit` too.

### `.env.production` (new, repo root)

```sh
# Read by `astro build` only. The scores API is served by the same Worker as the site, under /api.
PUBLIC_API_BASE=/api
```

### `.dev.vars.example` (new, repo root)

`IP_SALT=change-me`

### `src/lib/redirects.ts` and `src/lib/redirects.test.ts` (new)

- `export const redirects: Record<string, string>`: the seven entries now inline in `astro.config.ts`, unchanged.
- `export function toRedirectsFile(map: Record<string, string>): string`: one line per rule in Cloudflare's `_redirects` format, `<from> <to> 301`, ending with a newline. For a source that ends in `/` and is longer than `/`, also a line for the same source without the trailing slash, so `/resume` reaches `/cv/` in one hop. Order follows the map.
- Tests: the trailing-slash pair is written, every line ends in ` 301`, the output ends with one newline, and the real `redirects` map produces 14 lines.

### `astro.config.ts`

- Import `redirects` and `toRedirectsFile` from `./src/lib/redirects`. `redirects: redirects` in the config replaces the inline object.
- Add an inline integration, last in `integrations`, named `fj:cloudflare-redirects`. On `astro:build:done` it writes `toRedirectsFile(redirects)` to `_redirects` in the build output folder (the hook's `dir` URL). One comment line: Cloudflare answers these with HTTP 301 before it looks at files.

### `public/_headers` (new)

```
# File names under /_astro/ contain a content hash, so a changed file gets a new name.
/_astro/*
  Cache-Control: public, max-age=31536000, immutable
```

### `package.json`

Scripts become:

```json
"dev": "astro dev",
"build": "astro build",
"preview": "wrangler dev",
"check": "astro check && tsc -p api/tsconfig.json --noEmit",
"test": "vitest run",
"cv:pdf": "node scripts/cv-pdf.mjs",
"db:migrate:local": "wrangler d1 migrations apply DB --local",
"db:migrate": "wrangler d1 migrations apply DB --remote",
"deploy": "npm run build && npm run cv:pdf && wrangler deploy"
```

`api:dev`, `api:deploy`, `api:migrate:local` and `api:migrate` are removed. No dependency changes.

### `.github/workflows/deploy.yml`

One job, `deploy`, on push to `master` and manual dispatch. `permissions: contents: read`. Concurrency group `deploy`, a running deployment is allowed to finish. Steps, in order:

1. checkout, setup-node from `.nvmrc` with npm cache (same action versions as today), `npm ci`.
2. `npm run check`, `npm test`, `npm run build`.
3. `npx playwright install --with-deps chromium`, `npm run cv:pdf`.
4. `npm run db:migrate`
5. `npx wrangler deploy`

Steps 4 and 5 get `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from the secrets of those names, as step-level `env`. No other step sees them. The Pages actions, the `pages` and `id-token` permissions, the `github-pages` environment, the `PUBLIC_API_BASE` variable and the `API_DEPLOY_ENABLED` gate are all removed.

`.github/workflows/ci.yml` does not change.

### `README.md`

- Intro: deployed to Cloudflare (one Worker: static site plus scores API) by GitHub Actions.
- Commands table: `preview` is "Serve the built site and the scores API together, as deployed, at `http://localhost:8787`. Run after `npm run build`". Replace the four `api:*` rows with `db:migrate:local`, `db:migrate` and `deploy` ("Build, print the CV PDF and deploy to Cloudflare").
- Layout table: add `wrangler.jsonc` (the Worker: static files, API, database binding) and mention `_headers` in the `public/` row. `api/` row: the scores API code and its database migrations.
- Scores API section:
  - It is part of the site's Worker and answers under `/api` on the site's own address. Requests: `GET /api/scores/:game?limit=20`, `POST /api/scores/:game`. Drop the sentence about the unprefixed paths.
  - `ALLOWED_ORIGINS` (`wrangler.jsonc`) lists other origins that may call it from a browser: the local dev server on any port.
  - File table: `wrangler.jsonc` in place of `api/wrangler.jsonc`.
  - Local run, no Cloudflare account needed:

    ```sh
    cp .dev.vars.example .dev.vars   # once: the IP_SALT secret for local runs
    npm run db:migrate:local         # once, and after adding a migration
    npm run build
    npm run preview                  # site and API at http://localhost:8787
    ```

    To work on the game with hot reload, keep that running and start the dev server against it in another terminal: `PUBLIC_API_BASE=http://localhost:8787/api npm run dev`.
- Deployment section: replace it with the text under "Deployment" in this spec, adjusted only for Markdown layout.

## Out of scope

- Anything against a real Cloudflare account: `wrangler login`, `deploy`, `secret put`, `d1 create`, `--remote`. These are owner actions.
- DNS, the Cloudflare dashboard, GitHub repository settings and secrets, the old server.
- Committing, pushing, merging.
- Site pages, styles, content, the game UI, the rules engine, score validation, the database schema.
- Preview deployments for pull requests.
- The dev server already running on port 4321 on this machine. It belongs to another project. Do not stop or reuse it.

## Verification

Implementer and reviewer both run these. No step needs a Cloudflare account.

1. `npm run check`, `npm test`, `npm run build` pass.
2. After the build: `dist/_redirects` has 14 lines; `dist/_headers` exists; `dist/.nojekyll` does not; the built game script contains `/api` (the bundle writes it in backticks: ``grep -l '`/api`' dist/_astro/*.js``).
3. `npx wrangler deploy --dry-run` succeeds and lists the `DB` and `ASSETS` bindings.
4. `cp .dev.vars.example .dev.vars`, `npm run db:migrate:local`, then `npx wrangler dev --port <free port>` and, against it:

   | Request | Expected |
   | --- | --- |
   | `GET /` , `GET /blog/`, `GET /experiments/33traps/`, `GET /cv/` | 200 HTML |
   | `GET /blog` | 307 to `/blog/` |
   | `GET /resume/` and `GET /resume` | 301 to `/cv/` |
   | `GET /33traps/` | 301 to `/experiments/33traps/` |
   | `GET /nope/` | 404, the site's 404 page |
   | a file under `/_astro/` | 200, `Cache-Control: public, max-age=31536000, immutable` |
   | `GET /api/scores/33traps` | 200 `{"data":[]}` on a fresh database |
   | `GET /scores/33traps` | 404, the site's 404 page |
   | `GET /api/nope` | 404 JSON |
   | `POST /api/scores/33traps` with a finished game (`src/experiments/33traps/fixtures.ts`) | 201, then it appears in `GET` |

5. In a browser on that same address: open `/experiments/33traps/`, finish a game, submit a nickname. The score is saved and the leaderboard reloads. Every request stays on the one origin.
6. The hot-reload flow: `PUBLIC_API_BASE=http://localhost:<port>/api npm run dev` shows the leaderboard and saves a score across origins.
7. `npm run dev` with no variable: no submit form, as before.

## Deployment

Owner actions. This is the text for the README's "Deployment" section.

`.github/workflows/deploy.yml` runs on every push to `master`: check, test, build, print the CV PDF, apply the database migrations, deploy the Worker with the contents of `dist/`. `.github/workflows/ci.yml` runs check, test and build on pull requests and other branches. By hand the same is `npm run db:migrate`, then `npm run deploy`.

One-time setup, in order. None of it is needed to build or run locally.

**1. Account and first deploy. The domain is not touched yet.**

1. Create a free Cloudflare account at <https://dash.cloudflare.com/sign-up> and verify the email address.
2. `npx wrangler login`
3. `npx wrangler d1 create filipjelic-api`. Put the `database_id` it prints into `wrangler.jsonc` and commit that. If wrangler offers to edit the config for you, decline; the binding is already there.
4. `npm run db:migrate`
5. `npm run deploy`. The first deploy asks you to choose a `workers.dev` subdomain, then prints the address, `https://filipjelic.<subdomain>.workers.dev`.
6. `openssl rand -hex 32 | npx wrangler secret put IP_SALT`
7. Open the `workers.dev` address. Check the pages, play 33 Traps and save a score.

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
3. GitHub repository, Settings, Pages: unpublish the site, so GitHub stops building `master` with Jekyll. `flipio.github.io` stops answering.
4. Merge `next` into `master`. The deploy workflow publishes it.

**5. Clean up.** Delete the old server.

## Open questions

Each with the assumption taken.

1. **Where the custom domain is declared.** Assumed the dashboard, for the two-step go-live and a CI token without zone permissions. The cost is that the domain is not written down in the repo; the config and README say where it is.
2. **`www`.** Assumed it redirects to `https://filipjelic.com`, as the earlier spec decided, by a Cloudflare redirect rule.
3. **Names.** Assumed the Worker is `filipjelic`, since it is now the whole site. The database keeps the name `filipjelic-api`, the one already given to the owner in the setup steps.
4. **Who deploys.** Assumed GitHub Actions, because of the CV PDF step.
5. **`flipio.github.io`.** Assumed it may stop answering once Pages is unpublished.
6. **Google verification file.** `/google36e75c57b62aa8c6.html` will answer with a 307 to `/google36e75c57b62aa8c6`, which serves the file. Assumed Google follows a same-site redirect. If Search Console reports the site unverified, verify by DNS TXT record in Cloudflare.
7. **Pull request previews.** Assumed not wanted now.
8. **`workers.dev` address.** Assumed it stays on after go-live. Pages carry a canonical link to `filipjelic.com`.
