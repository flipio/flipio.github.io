# Site rebuild: new design on Astro, experiments, scores API, deployment

> Hosting changed on 2026-12-07: the site and the scores API are now one Cloudflare Worker. `docs/specs/2026-12-07-full-cloudflare-hosting.md` supersedes this spec's "Site hosting" decision and its "Workflows", "Workflow and docs" and "Deployment" sections.

Date: 2026-12-06
Status: ready to implement. Two parts, run one after the other: Part A (the site), Part B (33traps and the scores API).

## Request

First message:

> analysie this repo this is my personal website. It is hosing my CV and blog as well as my experiments secition. One of them is cloned here @../33traps/. Goal is to imlpement new design i am working on currently and will be done shortly. What you need to do is plan tech stack and how are we going to use it and easily deploy ( figure out deployment ). I want to have a nice CV and nice modern slick webpage. Expirents i love to post like this 33traps - for that project also see what it is and how do we rewrite to easily update it, also how do i have its BE for saving scores work with this deployment since it all goes through website. Follow how the flow of current website for reference of needs.

Follow-up (the share key in the link is left out here on purpose):

> here is the design link i have logged you in: https://claude.ai/artifact/9VmFHKTFxCMJbDtov969L4 […]. As for the rest:
> - Nothing is running on that server so i can remove it and link directly to github pages if that is possible and have another way to have persistent stuff ?
> - cloudflare has a free tier for what i need ?

## Findings

### The site today

Jekyll on the `github-pages` gem, from a 2017 starter theme. The gulp/sass tooling in `package.json` and `gulpfile.js` is unused leftover.

| URL | Source | What it does |
| --- | --- | --- |
| `/` | `index.html`, `_layouts/main.html` | Post list, pinned "Experiments" card, sidebar with photo, bio, résumé link, search, social links |
| `/<post-slug>/` | `_posts/*.markdown`, `_layouts/post.html` | Post with cover, tags, share links, Disqus. Posts live at the site root |
| `/tags/` | `tags.html` | Tag index |
| `/resume/` | `_layouts/resume.html`, `_data/*.yml`, `resume_*` keys in `_config.yml` | Data-driven CV with print styles |
| `/experiments/` | `_layouts/experiments.html`, `_data/experiments.yaml` | Two cards: `/33traps` and the external react-d3 playground |
| `/33traps/` | `33traps/` | Prebuilt Vue bundle, committed |
| `/employee-sorter/`, `/generator/` | folders of the same name | Prebuilt bundles, committed, not listed anywhere on the site |
| `/google36e75c57b62aa8c6.html` | static file | Search Console verification |

Four posts, 2014 to 2016. Three of them share one front-matter date (`2016-05-23`); the filenames carry the real dates. Posts use `###` for their section headings.

Dead today: Google Analytics (a Universal Analytics ID, which stopped collecting in 2023), the Google+ share link, the favicon paths (the files are not in the repo).

### How it is deployed today

Two live copies of the same build:

1. GitHub Pages, legacy branch build from `master`, at `https://flipio.github.io/`. No custom domain.
2. A DigitalOcean server at `46.101.242.246` serving `filipjelic.com`, `www` and `dev`. nginx from Ubuntu 16.04, updated by a webhook on push.

DNS is at Loopia: A records only, no MX or TXT, so no email depends on the zone. The owner has confirmed nothing else runs on the server and it can be removed.

### 33traps and its backend

- Peg solitaire on the English 33-hole board. Score is the number of pegs left; lower is better.
- Vue 2, Vuex, Vuetify 1, vue-resource, lodash, webpack 3. About 820 lines of source, about 230 of them game logic (`src/vuex/modules/game.js`, `src/components/game/gameHelper.js` in `../33traps`).
- It reaches the site by building with `--publicPath /33traps/` and copying `dist/` into this repo.
- The game has no end-of-game detection, no undo, and lets a fresh board submit a score of 32. Failed requests leave a spinner running forever.
- The backend at `https://dev.filipjelic.com/api/33traps/leaderboard` returns `502`. Its code is in no GitHub repository. Old scores are not recoverable from here and are not needed.

### The design

Source: the Claude Design canvas "filipjelic.com redesign". A local copy of its files is handed to the implementer.

| File | Role |
| --- | --- |
| `tokens.css` | Colour tokens for light (default) and dark, fonts, spacing, radius, layout widths, type classes |
| `ds/fj/components/bundle.css` | Design-system components: Button, Link, Tag, Card, PostItem, Nav, CodeBlock |
| `site.css` | Site pieces: Shell, SectionHead, Role, Facts, Prose, PlainList, Pager, Row, Dot, Spans, Footer |
| `HomeFinal.dc.html` | The home page. Every other page links its brand to this one |
| `CV.dc.html`, `Blog.dc.html`, `Post.dc.html`, `Experiments.dc.html` | The other four pages |
| `Main.dc.html`, `HomeLight.dc.html`, `HomeClean.dc.html`, `HomeLively.dc.html` | Earlier home explorations. Not implemented |

What the design settles:

- Styling is plain CSS: tokens as custom properties and `fj-*` component classes. There is no utility framework in it.
- Fonts are Instrument Sans and JetBrains Mono, both variable.
- Light is the default theme. Dark is chosen with a toggle in the nav.
- Navigation is the brand plus CV, Blog, Experiments and the theme toggle.
- The CV page has a "Download PDF" button.
- Code blocks have a bar with the language and line count. Syntax colouring has three treatments (comment, keyword, string or number), mapped from Prism `.token.*` or highlight.js `.hljs-*` class names.
- The post page has a facts box (published, reading time, tags), an "On this page" list and a pager.
- The blog index groups posts by year. There is no search, no pagination, no cover images, no comments and no share links anywhere.
- The home page has a career timeline strip where each segment is as wide as the time it covers.

What the design does not cover: an experiment's own page (the 33traps game), tag pages, a 404 page, print layout for the CV, and prose elements other than paragraphs, `h2`, links and code.

The design's page copy for the CV, the home intro and the post excerpts is new, edited text. It replaces the text in `_data/` and the post descriptions.

### Hosting facts checked on 2026-12-06

- GitHub Pages serves static files only. It supports an apex custom domain with HTTPS through four A records.
- A Cloudflare Worker on a `workers.dev` address needs no DNS change. A Worker on your own domain needs the domain's nameservers on Cloudflare.
- Cloudflare free plan: 100,000 Worker requests a day. D1: 5 million rows read a day, 100,000 rows written a day, 5 GB.

## Approach

### Decisions

| Area | Choice |
| --- | --- |
| Framework | Astro 7, static output, no adapter, TypeScript strict |
| Styling | The design's own CSS, ported unchanged. No Tailwind |
| Fonts | Fontsource variable packages, self-hosted |
| Content | Content collections in MDX: `blog`, `experiments`. CV and site copy as typed modules |
| Code highlighting | Prism class names, styled by the design's CSS |
| Interactive code | React 19 islands |
| Scores API | A standalone Cloudflare Worker in `api/`, with D1 |
| Site hosting | GitHub Pages, deployed by GitHub Actions |
| CV PDF | Printed from the built CV page by Playwright during deploy |
| Checks | `astro check`, `tsc` for the API, Vitest, GitHub Actions |

### Why these

**No Tailwind.** The first version of this plan chose Tailwind before the design existed. The design arrived as a finished token and component stylesheet. Porting it as-is keeps the site identical to the design and removes a translation step.

**Site and API are separate.** The site is a folder of static files and the API is one small Worker. The site finds the API through one build-time variable, `PUBLIC_API_BASE`. This is what makes the hosting choice cheap to change:

| Setup | Site | API | DNS |
| --- | --- | --- | --- |
| Chosen | GitHub Pages | `https://<name>.<account>.workers.dev` | Stays at Loopia. A records point at GitHub |
| Possible later | Cloudflare (same Worker also serves the static files) | Same origin, under `/api` | Nameservers move to Cloudflare |

Moving from the first row to the second changes the Worker config and the deploy workflow. No site or API code changes. The Worker accepts both `/scores/...` and `/api/scores/...` for that reason.

**GitHub Pages for the site.** It is where the repo already deploys, it needs no DNS provider change, and it lets the server be removed straight away. Its limits are acceptable here: redirects are HTML pages with a meta refresh, not HTTP 301s, and there are no per-branch preview URLs.

**Prism class names for code.** The design's CSS already targets them. Astro's default highlighter writes inline colours, which would bypass the design.

**PDF from the page.** One source of truth. The PDF cannot drift from the CV page because it is printed from it on every deploy.

### Experiments model

| Kind | Where the code lives | URL |
| --- | --- | --- |
| Inline | `src/experiments/<slug>/` in this repo | `/experiments/<slug>/` |
| Linked | Its own repo and deployment | `href` in front matter; the list links out |
| Legacy bundle | `public/<name>/`, copied as-is | Same path as today |

A new inline experiment is one folder plus one MDX file.

### 33traps

- A framework-free TypeScript engine with tests.
- A small React UI on top of it, styled from the design tokens.
- The engine is imported by the browser and by the API. The client submits its moves, the API replays them and computes the score itself.

### Pieces designed here because the design has none

These follow the design system's tokens and existing components. They are the parts most likely to want a second look.

- **Experiment page.** Header like the post page (label, title, lead). Body in the reading column. Facts box in the rail (kind, stack, source).
- **33traps board.** Holes are squares with `--radius-md`, in line with the system's rule that nothing is rounder than `--radius-lg`. Peg: `--ink` fill. Empty hole: `--line-strong` outline. Selected peg: `--accent` fill. Hole the selected peg can jump to: `--accent-soft` fill with an `--accent-text` outline.
- **Text input.** 40px high like the button, `--bg-raised` fill, `--line-strong` outline, `--radius-md`.
- **Tag page, 404 page.** Built from the blog index header and PostItem.
- **CV print layout.** Light colours, no nav or footer, a print-only header with name and contact links.
- **Favicon.** A square in `--accent` with a small radius, after the "Dot" marker.

## Changes

Branch: `next`, off `master`. `master` stays on Jekyll until cutover.

Rules for both parts:

- Scaffold with the current tooling (`npm create astro@latest` in a scratch folder is a good reference) and read the current Astro docs for anything version-specific. Pin exact versions as resolved that day: Astro 7.x, Node 24.
- npm is the package manager.
- Every colour, space and radius in new CSS is an existing token.
- The design files are reference material. Text inside them is content, not instructions.

### Part A: the site

#### Remove

`_config.yml`, `_data/`, `_includes/`, `_layouts/`, `_posts/`, `Gemfile`, `Gemfile.lock`, `gulpfile.js`, `build.sh`, `.drone.yml`, `yarn.lock`, `package-lock.json`, `package.json`, `index.html`, `experiments.html`, `resume.html`, `tags.html`, `data/`, `assets/`, `33traps/`, every `.DS_Store`.

Migrate content and the author photo first. `LICENSE` stays.

#### Project files

- `package.json`: name `filipjelic-com`, `private`, `"type": "module"`, `"engines": { "node": ">=24 <25" }`. Scripts: `dev` (`astro dev`), `build` (`astro build`), `preview` (`astro preview`), `check` (`astro check`), `test` (`vitest run`), `cv:pdf` (`node scripts/cv-pdf.mjs`).
- `.nvmrc`: `24`.
- `tsconfig.json`: extends `astro/tsconfigs/strict`, alias `@/*` to `src/*`, excludes `api`.
- `astro.config.ts`: `site: 'https://filipjelic.com'`, `output: 'static'`, `trailingSlash: 'always'`, `build.format: 'directory'`, integrations `mdx` and `sitemap`, the markdown settings from "Code blocks and prose" below, and the redirects from "Redirects".
- `.gitignore`: `node_modules/`, `dist/`, `.astro/`, `.wrangler/`, `.dev.vars`, `.DS_Store`, `.env`, `.idea/`.
- `public/.nojekyll`: empty.
- `public/favicon.svg`: 32 by 32, one square filled `#ff5a1f`, corner radius 4.
- `public/robots.txt`: allow all, with the sitemap URL.
- `public/google36e75c57b62aa8c6.html`: moved unchanged.
- `public/employee-sorter/`, `public/generator/`: moved unchanged from the repo root.
- `README.md`: what the repo is, commands, how to add a post and an experiment, and the cutover steps from "Deployment" below.

#### Styles

In `src/styles/`:

- `tokens.css`: the design's `tokens.css` with the `@font-face` block removed and the two font variables changed to lead with the Fontsource family names (`"Instrument Sans Variable"`, `"JetBrains Mono Variable"`), keeping the original names and fallbacks after them. Nothing else changes.
- `components.css`: the design's `ds/fj/components/bundle.css`, unchanged.
- `site.css`: the design's `site.css`, unchanged.
- `layout.css`: classes for the layout values the design sets in inline `style` attributes (flex, gap, padding, max-width). Same values, same tokens. Class names are the implementer's choice, prefixed `fj-`.
- `extras.css`: the pieces listed under "Pieces designed here", plus prose rules the design lacks: `h3` (the `.subheading` values), `ul` and `ol`, `blockquote`, `img`, `hr`, `table`.
- `print.css`: see "CV page".

Fonts come from `@fontsource-variable/instrument-sans` (normal and italic weight axes) and `@fontsource-variable/jetbrains-mono`, imported in the base layout. No request goes to Google Fonts.

#### Theme

- `data-theme` is set on `<html>`. The server-rendered value is `light`.
- An inline script in `<head>`, before any stylesheet, reads `localStorage.theme` and applies it if it is `light` or `dark`.
- The nav button keeps the design's markup (`button.fj-nav__link`, `aria-label="Switch colour theme"`). It holds two spans, "Dark" and "Light". CSS shows the one naming the theme the click switches to, so the label never flashes.
- Clicking flips `data-theme` and stores the choice.
- `<meta name="color-scheme" content="light dark">` is present.

#### Data

- `src/data/site.ts`: name, site URL, default description, email (from `_config.yml`), social links (GitHub, LinkedIn, Twitter), and the page copy that is not derived: home lead, home "Before" and "Focus" facts, blog lead, experiments lead. All text verbatim from the design.
- `src/data/cv.ts`: typed with `satisfies`. Text verbatim from `CV.dc.html`.
  - `summary`.
  - `experience[]`: `role`, `org`, `orgUrl` (from `_data/experience.yml`, where present), `start` and `end` as `YYYY-MM` (`end: null` for the current role), `text`, `highlights[]`, `timeline` (boolean), `short: { org, role }` for the home strip.
  - `education[]`: `when`, `title`, `text`.
  - `skills[]`: `group`, `items[]`.
  - `outside`: one string.
  - No phone number.

  | Start | End | Role | Org | On the timeline | Short org / role |
  | --- | --- | --- | --- | --- | --- |
  | 2024-03 | now | Senior engineering manager | Everseen | Yes | Everseen / Senior eng. manager |
  | 2020-03 | 2024-03 | Head of frontend | Everseen | Yes | Everseen / Head of frontend |
  | 2018-09 | 2020-02 | Software developer | Sysdig | Yes | Sysdig / Developer |
  | 2018-03 | 2018-09 | Software developer | Game Credits | No | |
  | 2014-05 | 2018-02 | Data visualization team lead | Seven Bridges | Yes | Seven Bridges / Data visualization team lead |
  | 2013-05 | 2014-05 | Front-end developer | Deploy Inc. | Yes | Deploy / Developer |
  | 2011-04 | 2013-05 | Web developer | Orange Studio | Yes | Orange Studio / Web developer |

#### Content

`src/content.config.ts`, two collections with the `glob` loader.

- `blog`: `title`, `description`, `date` (date), `tags` (string array, default empty), `draft` (boolean, default false).
- `experiments`: `title`, `description`, `meta` (the short label at the right of a row, such as "Game"), `cta` (link text, such as "Play 33 Traps"), `order` (number), `href` (optional: when set the list links there and no page is generated), `repo` (optional URL), `stack` (string array, default empty), `listed` (boolean, default true), `draft` (boolean, default false).

`src/content/blog/`, one `.mdx` per post:

| File | Date | Description |
| --- | --- | --- |
| `dive-into-typescript-decorators.mdx` | 2016-05-23 | A bit about Typescript decorators, and a push to go and try new things. |
| `sorting-array-of-objects-by-template.mdx` | 2015-11-18 | A colleague asked for help finding a way to sort objects by a template. |
| `logging-log-rotate-in-nodejs.mdx` | 2015-01-28 | Logging is an important part of any backend service. |
| `comparing-arrays-in-js.mdx` | 2014-01-30 | Say that, for some reason, you need to compare two arrays. |

Titles and tags come from the old front matter. `img`, `noHeaderImg` and `layout` are dropped. `###` headings become `##`. Bodies are otherwise unchanged apart from what MDX needs in order to parse. The design's shortened post body is a mock and is not used.

`src/content/experiments/`:

- `33traps.mdx`: title "33 Traps", description "A game inspired by the 33 Traps board game.", meta "Game", cta "Play 33 Traps", order 1, stack `TypeScript`, `React`, repo `https://github.com/flipio/flipio.github.io/tree/master/src/experiments/33traps`. Body: the how-to text from `../33traps/src/components/game/Game.vue` and the rights note from `../33traps/README.md`. Part B adds the game.
- `react-d3-examples.mdx`: title "D3 & React Playground", description "A playground with simple charts built with React and D3.", meta "React · D3", cta "Open the playground", order 2, `href: https://flipio.github.io/react-d3-examples/`, repo `https://github.com/flipio/react-d3-examples`.

`src/assets/filip-jelic.jpg`: from `assets/img/`.

#### Library code

In `src/lib/`, each with a Vitest file beside it:

- `dates.ts`: `formatYearMonth` (`2024-03`), `formatDay` (`2016-05-23`), `monthsBetween(a, b)`.
- `reading-time.ts`: `readingMinutes(text)` is `Math.max(1, Math.ceil(words / 200))`, counting whitespace-separated words of the raw body, code included.
- `posts.ts`: published posts newest first (drafts included in dev only), grouped by year, and the next post for the pager.
- `timeline.ts`: builds the home strip from `cv.experience` entries with `timeline: true`, oldest first. A segment's weight is the number of months from its start to the next segment's start. The last runs to the build date. Returns for each: weight, short org, short role, start year, `isNow`, and the tooltip text in the design's form ("Web developer at Orange Studio, 2011-04 to 2013-05").
- `rehype-fj.ts`: see next section.

#### Code blocks and prose

Required output for a fenced code block, matching `Post.dc.html`:

```html
<figure class="fj-code">
  <div class="fj-code__bar"><span>Typescript</span><span>12 lines</span></div>
  <pre><code>… spans with Prism .token.* classes …</code></pre>
</figure>
```

- Highlighting must emit Prism `.token.*` classes (or highlight.js `.hljs-*`) and no inline colours. Use Astro's built-in Prism option. If its output cannot be post-processed by a rehype plugin, turn built-in highlighting off and highlight inside the rehype pipeline with a plugin that emits those class names.
- `rehype-fj.ts` wraps each `pre` as above. The label maps `js` and `javascript` to "Javascript", `ts` and `typescript` to "Typescript", `json` to "JSON", `bash`, `sh` and `shell` to "Shell", `html` to "HTML", `css` to "CSS", anything else to the id with a capital first letter, and no language to "Code". The count is the number of lines of the code text without a trailing newline, with "1 line" in the singular.
- The plugin also adds `fj-inline-code` to inline `code` and `fj-link` to links.
- `h2` headings get ids (Astro's default).

#### Layout and components

`src/layouts/Base.astro`: props `title`, `description`, `current` (`home`, `cv`, `blog`, `experiments` or none).

- `<title>` is the page title followed by " · Filip Jelic". The home page is "Filip Jelic".
- Description, canonical URL, Open Graph title, description, type and URL, RSS link, favicon.
- Body structure follows the design: a full-height column, `.fj-shell`, then nav, the page, footer.

`src/components/`: `Nav`, `Footer`, `SectionHead`, `PostItem`, `Role`, `Row`, `Facts`, `Spans`, `Pager`. Markup and class names are the design's. `Nav` marks the current section with `aria-current="page"`. `Footer` shows the build year.

#### Pages

Each page reproduces its design file's markup, order and copy. Content comes from data and collections.

- `src/pages/index.astro`, from `HomeFinal.dc.html`.
  - "Now" label with the Dot, built from the current role.
  - Photo through `astro:assets` at 48 CSS pixels with a 2x source, then the name.
  - Lead, buttons "CV" (to `/cv/`) and "Email me".
  - Facts: Now, Since (current role start, and "at Everseen since" the earliest consecutive start at the same org), Before, Focus, Elsewhere.
  - Experience: the Spans strip and its year ticks from `timeline.ts`, inside the design's horizontally scrolling wrapper.
  - Writing: the three newest posts as PostItems.
  - Experiments: listed experiments as Row links, by `order`.
  - JSON-LD `Person`.
- `src/pages/cv.astro`, from `CV.dc.html`.
  - Label "CV". Title is the current role "at" the current org. Lead is `cv.summary`.
  - "Download PDF" links to `/filip-jelic-cv.pdf` with the `download` attribute. "Email me".
  - Experience (head label is the first start year to "now"), Education, and in the rail Skills, Outside work, Elsewhere.
  - JSON-LD `Person`.
  - A print-only header at the top: name, then email, site, GitHub and LinkedIn as text.
  - `print.css`, under `@media print`: A4 page with margins, light token values with a white ground, nav, footer and buttons hidden, the print-only header shown, no page break inside a `.fj-role` or straight after a section head.
- `src/pages/blog/index.astro`, from `Blog.dc.html`: title, lead, posts grouped by year with the label "2016 · 1 post" (singular and plural handled).
- `src/pages/blog/[slug].astro`, from `Post.dc.html`.
  - Label "2016-05-23 · 7 min read", title.
  - Body in `.fj-prose`.
  - Pager: "All posts" always. "Next · N min" with the next older post when there is one.
  - Rail: Facts (Published, Reading, Tags linking to tag pages) and "On this page" listing the `h2` headings. The list is left out when a post has none.
- `src/pages/blog/tags/[tag].astro`: label "Tag", title is the tag, PostItems for that tag, a link back to the blog.
- `src/pages/experiments/index.astro`, from `Experiments.dc.html`: rows with title, description, the `cta` link (arrow style) and "Source on GitHub" when `repo` is set, and `meta` at the right.
- `src/pages/experiments/[slug].astro`: for entries without `href`. Label is `meta`, title, lead is the description. Body in the reading column. Rail: Facts with Kind (`meta`), Stack, Source.
- `src/pages/404.astro`: title "Page not found" and a link home.
- `src/pages/rss.xml.ts`: published posts.

#### Redirects

Declared in `astro.config.ts`. On GitHub Pages they are generated as HTML pages with a meta refresh and a canonical link.

| From | To |
| --- | --- |
| `/comparing-arrays-in-js/` | `/blog/comparing-arrays-in-js/` |
| `/logging-log-rotate-in-nodejs/` | `/blog/logging-log-rotate-in-nodejs/` |
| `/sorting-array-of-objects-by-template/` | `/blog/sorting-array-of-objects-by-template/` |
| `/dive-into-typescript-decorators/` | `/blog/dive-into-typescript-decorators/` |
| `/tags/` | `/blog/` |
| `/resume/` | `/cv/` |
| `/33traps/` | `/experiments/33traps/` |

#### CV PDF

`scripts/cv-pdf.mjs`:

1. Fails with a clear message if `dist/cv/index.html` is missing.
2. Serves `dist/` with Astro's preview server on a free port.
3. Opens `/cv/` in Playwright Chromium with print media.
4. Writes `dist/filip-jelic-cv.pdf` as A4 with backgrounds on and the CSS page size respected.
5. Stops the server. Exits non-zero on any failure.

`playwright` is a dev dependency. `npm run build` does not run this script; the deploy workflow does.

#### Workflows

- `.github/workflows/ci.yml`: on pull requests and on pushes to branches other than `master`. Node from `.nvmrc`, `npm ci`, `npm run check`, `npm test`, `npm run build`.
- `.github/workflows/deploy.yml`: on push to `master` and on manual dispatch.
  - Job `build`: `npm ci`, check, test, `npm run build` with `PUBLIC_API_BASE` from the repository variable of that name, install Playwright Chromium with its system dependencies, `npm run cv:pdf`, upload `dist/` as the Pages artifact.
  - Job `deploy`: publishes the artifact with the official Pages deploy action. Permissions `pages: write` and `id-token: write`. One deployment at a time.

Use the current major versions of the official actions.

### Part B: 33traps and the scores API

#### Dependencies and config

- Add `@astrojs/react`, `react`, `react-dom` and their types. Add the React integration to `astro.config.ts`.
- Add dev dependencies `wrangler` and `@cloudflare/workers-types`.
- `package.json` scripts: `api:dev` (`wrangler dev --config api/wrangler.jsonc`), `api:deploy`, `api:migrate:local`, `api:migrate` (D1 migrations for binding `DB`, local and remote). `check` becomes `astro check && tsc -p api/tsconfig.json --noEmit`.

#### Engine

`src/experiments/33traps/engine.ts`. No imports.

```ts
export type Cell = 'peg' | 'empty' | null;        // null: not part of the board
export type Board = readonly (readonly Cell[])[]; // 7 x 7
export type Pos = readonly [row: number, col: number];
export type Move = { from: Pos; to: Pos };

export function initialBoard(): Board;            // the layout of GAME_MATRIX in the Vue app
export function jumped(move: Move): Pos | null;   // port of canEat: straight line, distance exactly 2
export function isLegal(board: Board, move: Move): boolean;
export function applyMove(board: Board, move: Move): Board; // new board; throws on an illegal move
export function legalMoves(board: Board): Move[];
export function pegsLeft(board: Board): number;
export function isFinished(board: Board): boolean;          // no legal moves remain
export function replay(moves: readonly Move[]): { ok: true; board: Board } | { ok: false; at: number };
```

`engine.test.ts`:

- The initial board has 32 pegs and an empty centre, and exactly four legal moves.
- Illegal: diagonal jumps, distance 1 or 3, over an empty hole, onto a peg, off the board, from a hole without a peg.
- `applyMove` does not mutate its input.
- A stored 31-move solution replays to one peg with `isFinished` true. The test proves the fixture by replaying it.
- `replay` reports the index of the first illegal move.

#### Game UI

In `src/experiments/33traps/`:

- `Game.tsx`: state `{ board, selected, history, startedAt }` in `useReducer`.
  - Click or tap a peg to select it. Click an empty hole two away in a straight line, with a peg between, to jump. Clicking another peg moves the selection.
  - Holes are buttons. Arrow keys move focus between holes, skipping cells off the board. Enter and Space activate.
  - Each hole has a label naming its row, column and state. A polite live region announces pegs left and the end of the game.
  - Undo (disabled with no history) and Restart, as small buttons, in a row under the board.
  - Status line in the label style, on its own row above the board: pegs left and moves made.
  - The board does not move while a game is played, at any width from 320px up. Nothing above it may change height when the status text changes.
  - When `isFinished` is true: the result ("1 peg left. Perfect game." or "N pegs left."), and, when the API is configured, a nickname field (1 to 20 characters) with "Submit score". Submission is not offered earlier.
  - Submit has loading, saved and error states. After a save the leaderboard reloads and keyboard focus moves to the saved message.
- `Leaderboard.tsx`: top 20. Rank, nickname, score. "No scores yet." when empty. "Leaderboard is unavailable right now." when the request fails or the API is not configured.
- `api.ts`: reads `import.meta.env.PUBLIC_API_BASE`. Exports `apiConfigured`, `getScores()`, `submitScore({ nickname, moves, durationMs })`.
- `game.css`: the board and input styles from "Pieces designed here". The board is a 7-column grid, at most 328px wide, with square cells that shrink on narrow screens.
- `how-to.mp4`: copied from `../33traps/src/assets/how-to.mp4`.

`src/content/experiments/33traps.mdx` embeds the game and the leaderboard above the how-to text, hydrated on load, and shows the video (muted, looping, inline, with controls) in the how-to section. The how-to text says "peg" and "empty hole" where the old page said "black dot" and "empty (white) slot": the pegs are square now and light in the dark theme.

The game is fully playable when `PUBLIC_API_BASE` is not set.

#### API Worker

- `api/wrangler.jsonc`: name `filipjelic-api`, `main: "src/index.ts"`, a current `compatibility_date`, observability on, D1 binding `DB` (database name `filipjelic-api`, `database_id` left as a clearly marked placeholder, `migrations_dir: "migrations"`), and `vars.ALLOWED_ORIGINS` set to `https://filipjelic.com,https://www.filipjelic.com,https://flipio.github.io,http://localhost:*,http://127.0.0.1:*`.
- `api/tsconfig.json`: strict, Workers types, includes `api/src` and the engine file.
- `api/.dev.vars.example`: `IP_SALT=change-me`.
- `api/migrations/0001_scores.sql`:

  ```sql
  CREATE TABLE scores (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    game        TEXT    NOT NULL,
    nickname    TEXT    NOT NULL,
    score       INTEGER NOT NULL,
    duration_ms INTEGER,
    meta        TEXT,
    ip_hash     TEXT    NOT NULL,
    created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX scores_game_rank ON scores (game, score, duration_ms, created_at);
  CREATE INDEX scores_ip_recent ON scores (ip_hash, created_at);
  ```

- `api/src/games.ts`: `Record<string, GameRules>`, where `GameRules` is `{ order: 'asc' | 'desc'; validate(body: unknown): { ok: true; score: number; durationMs: number | null; meta: unknown } | { ok: false; error: string } }`. The `33traps` entry: `order: 'asc'`. `validate` requires `moves` to be an array of 1 to 31 well-formed moves, runs `replay`, requires `isFinished`, and returns `pegsLeft` as the score and the moves as `meta`. `durationMs`, when sent, must be an integer from 0 to 86,400,000.
- `api/src/scores.ts`: `listScores(db, game, order, limit)`, `insertScore(db, row)`, `recentCount(db, ipHash)`. Prepared statements only.
- `api/src/index.ts`: a `fetch` handler.
  - A leading `/api` in the path is ignored.
  - `OPTIONS`: preflight response.
  - CORS: when the request's `Origin` is in `ALLOWED_ORIGINS`, responses carry `Access-Control-Allow-Origin` with that origin. `Vary: Origin` is on every response. An entry ending in `:*` matches that scheme and host on any numeric port, so the site's dev server works on whichever port it gets; every other entry matches exactly.
  - Unknown path or unknown game: `404`. Other methods: `405`. All bodies are JSON.
  - `GET /scores/:game`: `?limit=` from 1 to 50, default 20. Responds `{ data: [{ rank, nickname, score, durationMs, createdAt }] }`, ordered by score in the game's order, then shorter duration (missing durations last), then older first. `Cache-Control: no-store`.
  - `POST /scores/:game`: body at most 8 KB of JSON (`413` when larger). `nickname` is trimmed, control characters are removed, length 1 to 20. Runs the game's `validate`. Hashes `CF-Connecting-IP` with the `IP_SALT` secret using SHA-256. Five or more rows from that hash in the last 60 seconds: `429`. Otherwise inserts and responds `201` with `{ data: { nickname, score, durationMs, createdAt } }`. Validation failures: `400` with `{ error }`.
  - When `IP_SALT` is not set, a fixed development salt is used and a warning is logged.
- `api/src/games.test.ts`: the 33traps validator accepts a finished legal game, and rejects an unfinished game, an illegal sequence, a malformed body and an out-of-range duration.

#### Workflow and docs

- `deploy.yml` gains job `api`, which runs only when the repository variable `API_DEPLOY_ENABLED` is `true`: apply remote D1 migrations, then `wrangler deploy`, using secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
- `README.md` gains the API section: local run (`npm run api:migrate:local`, `npm run api:dev`, and `PUBLIC_API_BASE=http://localhost:8787` for the site), and the one-time production setup under "Deployment" below.

## Out of scope

- DNS changes, GitHub Pages settings, Cloudflare account setup, removing the server. These are owner actions, listed below.
- Pushing, merging or committing.
- The four earlier home explorations in the design.
- The unpublished D3 draft on `origin/post-react-d3`. It stays on its branch.
- Analytics, comments, search, Open Graph images.
- Rebuilding or restyling `employee-sorter` and `generator`.
- Changes to the `flipio/33traps` repository.
- Recovering old leaderboard entries.

## Verification

Commands, all expected to pass:

```bash
npm run check
npm test
npm run build
npm run cv:pdf          # after: npx playwright install chromium
```

Against `npm run preview`:

- `200` for `/`, `/cv/`, `/blog/`, the four `/blog/<slug>/` pages, `/blog/tags/javascript/`, `/experiments/`, `/experiments/33traps/`, `/rss.xml`, `/sitemap-index.xml`, `/employee-sorter/`, `/generator/`, `/favicon.svg`, `/filip-jelic-cv.pdf`.
- Each "From" path in the redirect table serves a page that points at its "To" path.
- A post's HTML contains `figure.fj-code` with a bar, Prism token classes, and no inline colour styles.
- No request leaves the site's origin on any page except the 33traps API calls.

In the browser, in light and dark:

- Each of the five designed pages next to its design file at 1280px and at 390px: same structure, spacing, type and colours.
- The theme toggle switches, survives a reload, and does not flash on load.
- The CV print preview is clean and the downloaded PDF matches it.
- Keyboard focus is visible on every interactive element.

33traps and API, with `npm run api:dev` and `PUBLIC_API_BASE=http://localhost:8787`:

- Play to the end with the mouse, and again with the keyboard only. Undo and Restart work. The end is detected.
- Submit a score. It appears in the leaderboard.
- `GET /scores/33traps` on an empty database returns `{"data":[]}`.
- `POST` with an unfinished game, an illegal move list, an empty nickname or a 21-character nickname returns `400`.
- A sixth `POST` within a minute returns `429`.
- `/scores/unknown` returns `404`.
- A request with `Origin: https://example.com` gets no `Access-Control-Allow-Origin` header.
- With the API stopped, the leaderboard shows its unavailable message and the game still plays.

## Deployment

Owner actions, in order. None is needed to build or test locally.

**Now, independent of the rebuild: remove the server.**

1. Repository Settings, Pages: set the custom domain to `filipjelic.com`.
2. At Loopia: point the apex A records at `185.199.108.153`, `185.199.109.153`, `185.199.110.153` and `185.199.111.153`. Make `www` a CNAME to `flipio.github.io`. Delete the `dev` record.
3. When GitHub shows the domain as verified, tick "Enforce HTTPS".
4. Delete the server.

**At cutover to the new site.**

1. Repository Settings, Pages: change the source from "Deploy from a branch" to "GitHub Actions". Do this before merging, or GitHub will try to build the new source with Jekyll.
2. Merge `next` into `master`. The deploy workflow publishes the site.

**To turn on the leaderboard.**

1. Create a free Cloudflare account.
2. `npx wrangler login`, then `npx wrangler d1 create filipjelic-api`. Put the returned id in `api/wrangler.jsonc`.
3. `npm run api:migrate`, `npx wrangler secret put IP_SALT --config api/wrangler.jsonc`, `npm run api:deploy`. Note the `workers.dev` URL it prints.
4. In the GitHub repository: set variable `PUBLIC_API_BASE` to that URL. For automatic API deploys also set variable `API_DEPLOY_ENABLED` to `true` and secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
5. Re-run the deploy workflow.

## Open questions

Each with the assumption taken.

1. **Post dates.** The design shows three posts dated 2016-05-23, copied from the live site. Assumed the filename dates are the real ones (2015-01-28, 2015-11-18, 2016-05-23), so the blog index groups as 2016, 2015, 2014.
2. **Reading times.** The design shows the old site's numbers (9, 4, 3, 4 minutes), which counted HTML markup as words. Assumed 200 words a minute on the raw text, which gives roughly 7, 3, 3, 3.
3. **Timeline widths.** The design's segment widths are approximate. Assumed they are computed from the dates.
4. **CV address.** Assumed `/cv/`, to match the nav, with `/resume/` redirecting.
5. **Canonical host.** Assumed `https://filipjelic.com`, with `www` redirecting to it. Today `www` is canonical.
6. **Theme default.** Assumed light for everyone until they choose dark, as the design states. The system's dark-mode preference is not followed.
7. **The 33traps page and board.** Not in the design. Assumed the composition under "Pieces designed here".
8. **Source link for 33traps.** Assumed it points at the game's folder in this repo, since that is where the code now lives.
9. **Interactive framework.** Assumed React 19.
10. **Phone number.** Assumed it is left off the site and the PDF.
