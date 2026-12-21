# EJ Fox's Website - AI Assistant Context

## Project Overview

Personal website and digital publishing system built with Nuxt 4. Primary purpose: publishing blog posts, predictions, and stats from multiple APIs. Content originates in Obsidian, gets processed to structured JSON, then served via Vue components.

## Current Status: ✅ Production Ready

- Runs under **pm2** on the VPS (process name `website2`, port 3006). Docker was retired 2026-05-06 — see "Deployment" section below.
- Dynamic tags system with journalist pyramid ordering
- Predictions system: timestamped + git-committed (NOT PGP-signed yet; see Predictions below)
- Multi-source API aggregation for personal stats
- Clean root directory (delete-driven cleanup completed)

## Key Architectural Components

### Content Pipeline

- **Input**: Markdown files in `content/blog/` with YAML frontmatter
- **Processing**: `scripts/build/processMarkdown.mjs` converts MD → structured JSON
- **Output**: Individual JSON files + `manifest-lite.json` for listings
- **Frontend**: Vue components consume processed JSON, not raw Markdown

### Dynamic Systems

1. **Tags Endpoint** (`server/routes/tags.json.ts`)
   - Serves `/tags.json` with journalist pyramid ordering
   - Combines static vocabulary + usage-frequency content tags
   - Structure: !special-tags first, then by usage count, then unused base tags

2. **Predictions System**
   - CLI tool `yarn predict` for personal predictions
     - SHA-256 hashing + Git commits for verification
     - **Reality check (2026-10-05):** the git commit is the only checkable proof.
       0 of 15 stored hashes reproduce (predict-pro.mjs hashes a gray-matter
       re-serialization that drifts), and `signed:` is a timestamp, not a PGP
       signature. The API exposes `gitCommit` only; don't call predictions
       "signed" or "cryptographically verified" until both are fixed.
     - Storage: `content/predictions/` as Markdown with YAML frontmatter
   - Calibration tracking: `yarn calibrate` generates Brier scores + calibration curves
   - Simple pipeline: make prediction → wait → resolve → track accuracy

3. **Stats Aggregation**
   - **Full Stats** (`server/api/stats.get.ts`) - Comprehensive stats with arrays and nested objects (~2.4KB)
     - Multi-source API integration: GitHub, YouTube, Chess.com, etc. (Last.fm removed 2026-12-14: its API went Pro-only)
     - Real-time personal metrics dashboard
     - Includes historical data, recent items, and detailed breakdowns
   - **Lite Stats** (`server/api/stats-lite.get.ts`) - Optimized for iOS Shortcuts (~345 bytes, 86% smaller)
     - Single numbers only, no arrays or nested objects
     - Top-level metrics from all services
     - 5-minute caching for cellular optimization
     - Perfect for iOS Shortcuts, widgets, and slow connections

4. **Gear Inventory System** (`pages/gear/index.vue`)
   - CSV-based gear tracking with weight calculations
   - Dynamic unit conversion (metric/imperial)
   - Tuftian data visualizations (weight distributions, histograms)
   - Ultra-dense data tables with 8px baseline grid
   - Container-based organization with inline statistics

5. **Threads Visualization** (`pages/threads.vue`)
   - D3.js force-directed graph on canvas (350vh scrollable)
   - Shows posts, scraps, and tags as interconnected nodes
   - Maypole tags: top 25 tags pinned in sine wave pattern down the page
   - anime.js staggered animations for node streaming
   - Tag pages: `/tag/[slug]` shows all content with that tag
   - Configurable constants at top of file:
     - `NODE_RADIUS`, `COLLISION_RADIUS`, `NODE_COLOR` - visual tuning
     - `NUM_MAYPOLES`, `CANVAS_HEIGHT_VH`, `BOUNDARY_FORCE_STRENGTH` - layout
     - `BLACKLISTED_TAGS` - tags excluded from visualization
   - Filters: toggle posts/scraps/tags visibility
   - Click nodes to navigate to content

## Important File Locations

### Critical Scripts

- `scripts/build/processMarkdown.mjs` - Main content processing pipeline
- `scripts/author/predict-pro.mjs` - Prediction creation CLI
- `server/routes/tags.json.ts` - Dynamic tags endpoint
- `server/api/gear-csv.get.ts` - Gear CSV data endpoint

### Key Components

- `pages/threads.vue` - D3 force-directed graph visualization
- `pages/tag/[...slug].vue` - Tag detail pages
- `components/gear/GearItem.vue` - Individual gear row component
- `utils/weight.ts` - Weight conversion utilities

### Configuration Files

- `nuxt.config.ts` - Nuxt configuration (Node server preset)
- `.env` - Environment variables (create from examples in README)
- `ecosystem.config.cjs` - pm2 production config (used on VPS, not in dev)

### Content Structure

```
content/
├── blog/YYYY/           # Published posts
├── blog/drafts/         # Work in progress
├── blog/projects/       # Project documentation
├── predictions/         # Cryptographic predictions
└── processed/           # Generated JSON output
```

## Development Patterns

### Delete-Driven Development Philosophy

> "When system hangs, delete code until it works. No clever fixes, no complex solutions. Find the bloat, delete it. Simple beats complex. Working beats perfect."

Applied throughout codebase for:

- Root folder cleanup (removed 15MB+ of lighthouse reports, build logs)
- Animation system (deleted looping animations causing flickering)
- Component simplification (projects page: 120+ lines → 25 lines)
- TCWM scoring system removal from gear page (complex → simple weight sorting)
- Typography consolidation (custom fonts → system Georgia serif)

### Content Processing Flow

1. **Write** in Obsidian with YAML frontmatter + tags
2. **Process** via `yarn blog:process` → generates JSON + usage counts
3. **Serve** via dynamic routes consuming processed JSON
4. **Deploy** via `git push origin main` (GH Actions builds + deploys automatically)

## Common Operations

### Content Management

```bash
# Process new blog posts
yarn blog:process

# Create cryptographic prediction
yarn predict --statement "AI will..." --confidence 80 --deadline 2025-12-31

# Check processed content
ls content/processed/2025/
cat content/processed/manifest-lite.json | jq '.[] | select(.draft != true)'
```

### Development

```bash
# Dev server (port 3006)
yarn dev

# Build for production
yarn build
```

### Deployment

Production runs under **pm2** as `website2` on the VPS (`ssh vps`), listening on `localhost:3006`.
Cloudflare Tunnel `tools-tunnel` routes `ejfox.com` → `localhost:3006`.

**GitHub Actions** (`.github/workflows/deploy.yml`) handles automated deploys on push to `main`.
A commit to main is the ONLY human step — a green run means ejfox.com serves it:
1. Processes markdown + builds on the GH runner (not the VPS — Nitro build bug)
2. Packages `.output/` **and `content/processed/`** as one tarball
3. Uploads via `appleboy/scp-action`
4. On the VPS: checks out the EXACT built SHA, lays CI's `content/processed`
   over the checkout (`private/` excluded — sealed envelopes stay git's),
   swaps `.output`, reloads pm2
5. Polls `/api/healthcheck` until it reports the built commit + `manifest: ok`.
   If not within ~30s it **rolls back automatically** (`.output.old`, previous
   SHA, `.processed.old`), alerts Discord, and fails the run
6. Verifies the public URL (through Cloudflare) serves the commit too

**Why CI's processed content is shipped:** pm2's cwd is `/data2/website2` and the
API reads `process.cwd()/content/processed` — i.e. the VPS *git checkout*. Before
2026-10-05 prod served whatever JSON was committed, so a markdown-only edit (a
Dispatch publish, or `draft: true`) deployed green and changed nothing.

**Processing cache is keyed on a content hash** (`sourceHash` in each JSON), not
mtimes — mtimes are meaningless on a fresh clone. Committed JSON is now only a
cache that keeps CI fast (a cold full reprocess is ~6 min); prod never serves it.
Drafting a post deletes its stale JSON.

Deploys are serialized (`concurrency: deploy-production`, queue not cancel).
`send-webmentions` and `mirror-atproto` run on `workflow_run` after a
**successful** deploy and read the `processed-content` artifact it uploaded.
`yarn deploy` pushes and watches that commit's run to completion.

```bash
# Automated deploy: just push to main
git push origin main    # triggers GH Actions, ~3 min end-to-end

# Manual deploy (build locally, scp to VPS) — ATOMIC extract-verify-swap.
# NEVER `rm -rf .output && tar xzf` in one step: a truncated tarball leaves the
# box with no .output/server/index.mjs → 502 on the next pm2 restart (this caused
# the 2026-09-14 outage). Stage, verify, then swap; keep .output.old for rollback.
# (The automated deploy also ships content/processed — see above. This manual
# path ships .output only, so it serves the VPS checkout's committed JSON.)
NITRO_PRESET=node-server yarn build
tar czf /tmp/website2-output.tar.gz .output
scp /tmp/website2-output.tar.gz vps:/tmp/
ssh vps 'cd /data2/website2 && \
  rm -rf .output.staging && mkdir .output.staging && \
  tar xzf /tmp/website2-output.tar.gz -C .output.staging --strip-components=1 && \
  test -f .output.staging/server/index.mjs && \
  rm -rf .output.old && { [ -d .output ] && mv .output .output.old; true; } && \
  mv .output.staging .output && \
  pm2 reload website2'
# Rollback if a deploy goes bad:  ssh vps 'cd /data2/website2 && rm -rf .output && mv .output.old .output && pm2 reload website2'

# After .env changes only (no code change)
ssh vps 'pm2 reload website2'

# Live logs
ssh vps 'pm2 logs website2'
```

**IMPORTANT**: Do NOT build on the VPS directly. Nitro 2.12.x has a heisenbug where `buildProduction()` silently skips the rollup step, producing `nitro-prerender` output instead of `node-server`. Always build locally or on GH runner and transfer `.output/`.

**Pm2 config**: `/data2/website2/ecosystem.config.cjs`. Loads env from `.env`, max 1G memory.
**Pm2 state persisted**: `~/.pm2/dump.pm2` (saved via `pm2 save`).
**SSH alias**: `ssh vps` (NOT `vps-pub`).

## Troubleshooting

### Nuxt Build Cache Corruption

**Error**: `"#internal/nuxt/paths" is not defined`

**Solution** (delete-driven development):

```bash
# Delete corrupted build artifacts
rm -rf .nuxt .output node_modules/.cache && yarn install && yarn build
```

### Content Processing Issues

```bash
# Debug content processing
DEBUG=true yarn blog:process

# Check individual processed files
cat content/processed/2025/post-name.json | jq .metadata

# Verify manifest structure
cat content/processed/manifest-lite.json | jq 'length'
```

### Production Issues (pm2)

```bash
# Health check (external)
curl https://ejfox.com/api/healthcheck

# Process status + memory
ssh vps 'pm2 list | grep website2'

# Live logs (Ctrl-C to exit)
ssh vps 'pm2 logs website2'

# Last 100 log lines
ssh vps 'pm2 logs website2 --lines 100 --nostream'

# Restart (kills + respawns; drops in-memory caches like monkeytype)
ssh vps 'pm2 restart website2'

# Reload (graceful; preserves in-memory caches across version cutover)
ssh vps 'pm2 reload website2'
```

### Gear Page Issues

**Problem**: Weights showing as 0 or NaN
**Cause**: CSV column name mismatch (`Weight_oz` vs `Base Weight ()`)
**Solution**: Update `utils/weight.ts` to use correct column name

**Problem**: Vue template errors with inline SVGs
**Solution**: Use simpler HTML entities or Unicode characters instead of complex SVGs in templates

## Current System Status

- **Build System**: Clean, zero ESLint errors after DELETE-DRIVEN cleanup
- **Build Location**: GH Actions runner (NOT the VPS — Nitro heisenbug)
- **Deploy Pipeline**: Push to main → GH Actions builds → scp to VPS → pm2 reload (~3 min)
- **Content Pipeline**: Obsidian → JSON processing working smoothly
- **Runtime**: pm2 on VPS (formerly docker; retired 2026-05-06)
- **Dynamic Tags**: Journalist pyramid ordering operational
- **Predictions**: Git-committed + calibration working; hash reproducibility and PGP signing NOT done
- **Root Folder**: Professional, no build artifacts or test debris
- **Gear System**: CSV-based inventory with Weight_oz column, no TCWM scoring
- **Typography**: Vault Alarm (display/headings) + Georgia serif (body) + mono (data); tokenized scale (see Typography System)
- **Data Tables**: Ultra-dense Tuftian design with inline sparklines
- **Sidenotes**: Ultra-simple 113-line client plugin, Tufte CSS approach
- **Layout**: Editorial left-aligned within max-w-screen-xl container
- **Privacy**: PII stripped from processed JSON, API routes hardened, backup/drafts excluded from build

## Sidenotes System (2025-09-29)

### Overview

Replaced complex 800+ line sidenotes system with ultra-simple 113-line client-side plugin that converts standard Markdown footnotes to margin notes.

### Implementation

- **Location**: `plugins/footnotes-to-sidenotes.client.ts`
- **Approach**: Pure client-side transformation of existing footnotes
- **Dependencies**: None - works with standard Markdown footnote HTML
- **Size**: 113 lines total

### How It Works

1. Markdown processor creates standard footnotes (`section[data-footnotes]`)
2. Plugin runs after page load (200ms delay)
3. Transforms footnotes into margin notes positioned absolutely
4. Hides original footnote section
5. Mobile fallback: Shows standard footnotes below content

### Layout System

```
[Browser Window]
    ↓
[Site Container: max-w-screen-xl mx-auto] ← 1280px centered
    ↓
[Article Container: px-4 md:px-8] ← Responsive padding
    ↓
[Content Wrapper: max-w-4xl] ← 896px, LEFT-ALIGNED (no mx-auto!)
    ↓
[Text Elements: max-w-prose] ← ~65ch for readability, LEFT-ALIGNED
```

### Key CSS Rules

- Sidenotes positioned at `left: calc(100% + 2rem)`
- Width: 240px
- Desktop only: Hidden on screens < 1280px
- Override all margin auto to ensure left alignment

### Known Issues & QA Needed

1. **Layout shift on load**: 200ms delay causes visible reflow
2. **Video embeds**: Some .mp4 files showing as blurred images
3. **Width consistency**: Need to verify all pages use same container widths
4. **Sidenote overlap**: Long sidenotes may overlap - needs vertical collision detection
5. **Print styles**: Sidenotes need proper print media handling

### Files Modified

- `plugins/footnotes-to-sidenotes.client.ts` - New sidenote plugin
- `components/blog/BlogPostContent.vue` - Simplified to basic wrapper
- `pages/blog/[...slug].vue` - Updated container widths
- Deleted 6 complex components and 3 experimental plugins

### Next Steps for QA

- [ ] Test sidenote behavior with multiple footnotes
- [ ] Verify mobile/tablet breakpoints
- [ ] Check print stylesheet behavior
- [ ] Test with very long sidenotes
- [ ] Verify no layout shift on slower connections
- [ ] Cross-browser testing (Safari, Firefox, Chrome)

## Diagrams — Mermaid via Pele (2026-10-17)

Write a ` ```mermaid ` fence in any post. `scripts/plugins/remarkMermaid.mjs`
renders it to inline SVG **at build time** with [Pele](https://pele.run)
(Obsidian's Mermaid-compatible renderer, zero deps). There is no client JS. The
`mermaid` package and `plugins/mermaid.client.ts` were deleted.

- **Theme** = `--pele-*` vars in `global.css` (under `:root`, `.dark` AND the
  dark media query, like the bg tokens). Light/dark switch without re-rendering.
  OLED dark: nodes are `#000`, separated by `--pele-border`.
- **Phones:** a diagram wider than 540px also ships a 360px re-layout (LR → TB),
  and CSS swaps it in below 640px (`.diagram-wide` / `.diagram-narrow`).
- **Parse errors** never fail the build. The block renders as escaped source
  with a `diagram error:` line, and processing logs `[diagram] file: …`.
- Labels are measured with Pele's Node width table, which is within ~1% of
  Georgia. Mermaid `themeVariables` and HTML labels are ignored, and inline
  `style`/`classDef` colors are fixed (they don't follow dark mode).
- The processing cache keys on source hash, so a renderer change only reaches
  old posts when they're reprocessed (`yarn blog:process` after clearing their JSON).

## Big posts — a .vue body next to the .md (2026-10-26)

When a post needs custom interactions or viz, EJ writes it as Vue.
`content/blog/2025/slug.vue` sits next to `slug.md`. The `.vue` is the body:
prose, components, `<script setup>`, `<style>`. The `.md` keeps only the
frontmatter. `pages/blog/[...slug].vue` renders the `.vue` in place of the
markdown HTML, so layout, TOC, footer and mobile are the same as any post.

- `yarn crown 2025/slug` (and Dispatch's "Convert to Vue Page") makes one
  from an existing post. Prose stays byte-identical.
- `processMarkdown` reads the `.vue`'s `<template>` back out for feeds,
  search, word count and TOC, and its cache hash covers the `.vue`. The
  internal-link audit scans it and reports `.vue` line numbers.
- Only public posts may have one: the prose ships in the JS bundle. A `.vue`
  next to any non-public post (see Post Visibility), or with no `.md`, fails
  processing.
- Gotchas (handled by crown, worth knowing when hand-writing): Nuxt splits a
  static `srcset` on commas and imports the pieces, so bind it
  (`:srcset="'…'"`); `{{` in prose needs `&#123;&#123;`; `<style>` inside the
  template must be `<component is="style">`.
- Peter Todd (`pages/blog/2024/the-mystery-of-peter-todd.vue`) is an older
  one-off page that predates this.

## Dead Internal Link Detection (2026-06-29)

Two separate link-health systems — don't confuse them:

- **External links** (`http(s)`) — checked only behind the `CHECK_LINKS=true`
  flag (network HEAD requests, slow). `yarn blog:check-links`,
  `yarn blog:fix-links`. Report: `data/linkrot-report.json`.
- **Internal links** (wikilinks + relative `.md` links) — checked on **every**
  `yarn blog:process`, no flag, no network. This catches links to missing posts
  and drafts (which 404 in production). Links to unlisted and scheduled posts
  are live.
  Report: `data/internal-linkrot-report.json`. Standalone: `yarn blog:dead-links`
  (add `--strict` to exit non-zero). Each dead link carries a `source:line` and a
  conservative "did you mean?" `suggestion` (wrong-folder exact-slug match or a
  same-folder near-typo only — never a draft target or the post itself).
  Covered by `scripts/utils/__tests__/internal-links.test.mjs`.

### How it works

- `scripts/utils/internal-links.mjs` owns BOTH the canonical wikilink→route
  resolution (`buildInternalHref`, imported by `remarkObsidianSupport`) AND the
  validity check. `buildValidRoutes()` builds the set of real published routes
  from source frontmatter with `isPublicSource()` (`visibility()` is not
  draft or sealed).
  `classifyInternalHref()` only judges the namespaces we fully enumerate
  (`/blog`, `/reading`, `/projects`) plus `/tag/<name>`; other dynamic routes
  are assumed valid. Bare wikilinks (`[[name]]`) route to `/tag/name`, and the
  tag page 404s a tag nothing uses, so a bare link is dead unless a public
  post carries that tag (2026-11-11: nine vault notes that were never
  published were linked from nine posts and 404'd in prod). A tag only
  *scraps* use can't be seen at build time and reads as dead too.
- **Reader UX**: a dead bare `[[note-name]]` renders as plain prose (nothing
  was ever there to strike through). Other dead wikilinks render as a non-clickable
  `<span class="internal-link internal-link-dead">` (strikethrough + ⊘ marker,
  styled in `global.css`) instead of an `<a>` that 404s. Validity is resolved at
  HTML-build time, so this state is baked into cached JSON — a link only restyles
  when its source post is reprocessed. The `data/internal-linkrot-report.json`
  audit, by contrast, always scans all source files and is always accurate.
- **The report never blocks the build, but one case blocks the commit**
  (2026-11-12). `yarn blog:dead-links --gate` fails when a *public* post links
  to something with no source file at all (a never-published `[[note]]`, a
  typo'd path). It runs in `.githooks/pre-commit` (working tree, ~0.3s) and
  `lint.yml`. A link to a *draft* doesn't block: it renders as a dead span and
  comes alive when the draft publishes. Each report entry carries `blocking`.
- **`lint.yml` stops at the first failing step.** ESLint runs first, so from
  2026-11-05 to 11-12 eleven lint errors in `scripts/og-image/` kept CI from
  ever reaching check-urls, the tests or this gate. Red Lint = no CI checks.

## Public URLs keep resolving (2026-10-22)

`2023/how-i-built-coach-artie` was live for over a year, then a 2025 restructure
set `draft: true`. CI stayed green and inbound links 404'd for a year; the only
trace was pm2 logs. Neither link check could see it (the links were on other
sites), so `scripts/meta/check-urls.mjs` checks the URLs themselves:

- **Every route public at the base commit, or seen live by Wayback**
  (`data/published-urls.json`), must still resolve: a public post, a redirect
  the real middleware lands on a public post (`legacyRedirect.ts` is loaded via
  jiti, not copied), or an entry in **`data/gone-urls.json`** saying why.
  Unpublishing is fine; doing it silently fails the check.
- **`data/redirects.txt` is the hand-kept list of permanent redirects**
  (2026-12-21): one `/old/path /new/path` per line, rules in its header. Use it
  when a URL that was handed to someone dies or moves. Its lines run first
  (`server/middleware/0-perma-redirects.ts`), so they beat the week-notes 410,
  and the check fails on a malformed line or a target that isn't public.
  Never delete a line.
- **A bare `[[post-name]]` that names a public post fails.** No folder means
  it routes to `/tag/post-name` (see `buildInternalHref`); write
  `[[blog/2023/post-name]]` / `[[projects/name]]`. The error prints the fix.
- Runs in **`.githooks/pre-commit`** (staged vs HEAD, ~0.4s) and **`lint.yml`**
  (PR vs base; push vs previous tip). On main a break fails one run, then
  goes quiet, so the hook is the real gate. `yarn check:urls` runs it by hand.
- `gone-urls.json` entries marked `PENDING` are posts that were live and got
  drafted with no decision recorded. Republish one and delete its line.
- Rules: `scripts/utils/url-stability.mjs` (pure, tested in
  `scripts/utils/__tests__/url-stability.test.mjs`). Re-pull Wayback history
  with `yarn check:urls:seed` (merges, never drops).

## Security & Privacy (2026-05-14)

### Build Output Privacy

`.output` contains **no** `content/` copy (removed 2026-10-19). Every server read is `process.cwd()/content/...`, which is the VPS git checkout in prod and a PR preview's own directory. So `content/backup/`, `content/drafts/` and sealed plaintext (`content/blog/private/`) can't ride along in a build. Don't re-add a content copy hook; read from `process.cwd()`.

### Content Processing Privacy

`scripts/build/processMarkdown.mjs` does NOT emit `sourcePath` or `sourceDir` in processed JSON. These were stripped in 2026-05 to prevent filesystem path leaks. Do not re-add them.

### Post Visibility (2026-10-31)

One function decides who sees a post: `visibility()` in **`utils/visibility.mjs`**
(plain JS, imported by server, pages, scripts and `nuxt.helpers.ts`; tests in
`utils/__tests__/visibility.test.mjs`). Five states, first match wins:

| state | when | at its URL | listings, feeds, sitemap, search, tags, on-this-day |
|---|---|---|---|
| `sealed` | in `private/` | ciphertext only (see Sealed Posts) | never |
| `draft` | `draft: true` | 404, no JSON written (except `projects/`, written for dev preview) | never |
| `scheduled` | `publishAt` (or `date`) in the future | 404 in prod | not until it lands |
| `unlisted` | `unlisted: true` | 200 + noindex, `.md` twin too | never |
| `public` | everything else | 200 | yes |

`isListed(post)` = public. `isServed(post, { dev })` = public or unlisted (dev
adds draft and scheduled). Any route that lists or serves posts calls one of
them; `server/utils/manifest.ts` `isListable` wraps `isListed` for manifest
readers. Never re-spell a flag check.

`hidden`, `password`/`passwordHash`, `inprogress`, `type: draft|private` and
`metadata.private` were **removed 2026-10-31**. A `hidden:` key fails both
`yarn lint:safety` and processing ("use draft: true or unlisted: true");
`password*` already trips the sealed-post tripwire. The seven `hidden` posts
became `draft: true`. `unlisted` is NOT private: anyone with the URL reads it.

The `/api/scraps` endpoint filters by `shared === true` in Supabase.

### Scheduled Posts (2026-09-11)

A post goes public at `publishAt` (frontmatter), falling back to its `date`. So
a future `date` alone schedules a post — and `publishAt` lets the displayed date
differ from the moment it goes live.

**Fully automatic — no rebuild needed.** Unlike a `draft` (whose JSON is never
written), a scheduled post *is* processed into `content/processed/` and gated at
**request** time, so `/blog/<slug>` serves the moment `publishAt` passes. Since
2026-10-05 the listings `/`, `/blog` and `/projects` are SSR (`LIVE_LISTINGS` in
`nuxt.config.ts`, not prerendered), so the post is *listed* at that moment too.
Keep anything those pages fetch per request fast or cached — `/api/github` is
a cached handler for exactly this reason (it takes 3–5s live).

One delay worth knowing: `/api/photo-posts` and `/api/suggest` cache for an
hour. Page caching is not a concern: `/blog/**` is `max-age=0` (browsers
revalidate) and Cloudflare doesn't cache HTML (`cf-cache-status: DYNAMIC`), so
there is nothing to purge.

**Timezone:** `publishAt: 2026-10-01` is parsed as **UTC midnight** — 8pm Sep 30
Eastern, i.e. the previous evening. Unquoted date-likes are coerced to UTC by the
YAML parser, while a *quoted* non-ISO value like `"2026-10-01 09:00"` is parsed in
the server's local zone instead. Avoid the ambiguity: always write an explicit
offset, e.g. `publishAt: "2026-10-01T09:00:00-04:00"`.

The embargo is the `scheduled` state of `visibility()` (see Post Visibility),
so every listing, the posts API, the sitemap and the prerender list hold it
without a separate check. `processMarkdown` keeps scheduled posts out of the
static artifacts (tags, on-this-day) the runtime gate can't reach.

### Sealed Posts (2026-09-14)

Link-protected posts on a public repo. Full design + threat model:
`docs/SEALED-POSTS.md`. The short version:

- Write it in the vault under `private/`. **The folder is the only switch** —
  no frontmatter key protects a post, so no typo in one can publish a post.
  The reverse *is* enforced: any `/protect|passw|secret|encrypt|seal|private/i`
  key on a post OUTSIDE `private/` is a fatal build error.
- `content/blog/private/` is **gitignored**, so the plaintext cannot be staged.
  What gets committed is `content/processed/private/*.json` — three keys
  (`slug`, `sealed`, `envelope`) and nothing else. No title, dek, tags or TOC.
- Publish with **`yarn seal`** (vault → seal → guard), then commit and push.
  It prints the capability link:
  `https://ejfox.com/blog/private/<slug>#k=<43 chars>`. The key is in the
  **fragment**, so it never reaches the VPS. `yarn seal:links` reprints them.
- **Do NOT use Dispatch or any vault→repo import for this** — sealed posts
  live only under `content/blog/private/` (gitignored); `yarn seal:import`
  touches only that one directory.
- Keys live in `.postkeys.json` (gitignored, 0600). **Back it up to 1Password
  — it is the only copy.** Per-post, and stable across edits so already-shared
  links keep working.
- Neither GitHub Actions nor the VPS ever holds a key or sees plaintext.
  Decryption happens in the reader's browser (WebCrypto), which means sealed
  posts **require JS and are not server-rendered** — a deliberate trade, see
  the design doc.
- Sealed posts are omitted from `manifest-lite.json` at write time, so every
  manifest-derived surface (feeds, sitemap, search, tags, prerender) is clean
  without a per-surface filter. Orphan cleanup is exempted for sealed JSON —
  the source doesn't exist on CI, and without the exemption the envelope would
  be deleted on every run. (As of 2026-10-27 the orphan sweep itself never
  fires: `getFilesRecursively` ignores its `.json` argument and returns only
  `.md`. A fix must also spare `goodreads-stats.json`, `rides/` and
  `index.json`, which other scripts write into `content/processed/`.)
- **A post must be born sealed.** Moving an already-committed post into
  `private/` leaves its plaintext in a public repo's history forever.

### `yarn blog:import` — removed 2026-09-26, replaced by Dispatch

The vault→repo importer (`scripts/blog/import.mjs`, plus `blog:watch` /
`publish.sh`) is gone. Its `processFile` wrote the vault file's raw bytes with
no re-serialization, so any import was a wholesale revert of every repo-side
edit — and by the end, all 163 matched files differed from the vault (draft
status, key renames like `aiInvolvement`→`ai-involvement`, tag normalization,
and 39 bodies with repo-side fixes the vault didn't have). Three destructive
bugs in it were fixed 2026-09-16 (wrong path depth, a blanket `rm -rf` that
deleted vault-trashed `reading/` notes with nothing to rebuild them from, and
root files like `inbox.md` importing as posts), and a guard was added to abort
before publishing an undrafted-in-vault post — but the underlying per-key
reconciliation it needed was never implemented, so it only ever refused to run
rather than fixing anything.

**Dispatch** (`content/blog/projects/website-dispatch.md`) replaces it: a
Tauri app that diffs vault notes against the repo per-file (LIVE / MODIFIED /
draft), previews with the real site renderer, and publishes with a one-click
git commit + push — no blanket overwrite. Use it for vault→repo publishing
going forward.

Run `node scripts/meta/frontmatter-sync-report.mjs` if you need the current
vault/repo drift numbers (used by `scripts/meta/vault-repo-merge.mjs`, a
diff/merge helper that is dry-run by default; `--apply` writes BOTH the vault
and `content/blog/`. Unaffected by this removal).

Sealed posts remain separate: `yarn seal:import` touches only the one
gitignored `content/blog/private/` directory and was never part of this.

### PII Checklist (run before publishing new content)

- No street addresses or house numbers in blog posts
- No `[[home/...]]` wikilinks that leak address slugs
- No `/Users/ejfox/` filesystem paths in code snippets (use `~/` instead)
- No `sourcePath` or `sourceDir` in processed JSON
- `content/backup/` and `content/drafts/` excluded from `.output/`
- Phone number in `public/resume.json` is intentionally public

## Typography System (2026-06-22)

Three font roles, one size scale. Keep it tokenized — **no arbitrary `text-[Npx]`**.

### Font roles

- **Vault Alarm** — display & headings. Applied to `h1`–`h6`, `.text-display`, and
  blog-post headings (`assets/css/global.css`). The geometric display sans.
- **Georgia serif** (`font-serif`) — body & reading. Body text, all
  `.blog-post-content` (except headings), and editorial utilities like `.dek` /
  `.card-title`. Has OpenType features enabled (`onum`, ligatures).
- **mono** (`font-mono`) — data, labels, stats, code. Anything tabular or
  metadata-flavored.

Ownership is clean: **`global.css` owns element typography** (h1–h6, body,
blog content); **`tailwind.css` owns component utilities** (`.dek`, `.card-title`
composing `font-serif`). Don't move heading rules between them.

### Size scale (2px increments, 4px line-height grid)

Defined in `tailwind.config.js` `theme.extend.fontSize` (3xs → 8xl), **except the
two micro-tokens** which live in `assets/css/tailwind.css` `@layer utilities` so
they're HMR-reliable and usable in `@apply`:

| token | px / line | use |
|---|---|---|
| `text-5xs` | 8 / 12 | pips, specimen micro (CSS @layer) |
| `text-4xs` | 9 / 12 | micro stat labels (CSS @layer) |
| `text-3xs` | 10 / 16 | dense stats |
| `text-2xs` | 12 / 16 | small labels |
| `text-xs` | 14 / 20 | captions |
| `text-sm` | 16 / 24 | body small |
| `text-base` | 18 / 28 | body |
| `text-lg` → `text-8xl` | 20 → 96 | lead → hero |

### Rules

- **Never** use arbitrary `text-[Npx]` — pick the nearest token (a 2026-06 codemod
  removed all 52). Same for line-height: prefer `leading-3` (12px) etc.
- Scoped component `<style>` `@apply` **cannot** resolve the `@layer`-utilities
  micro-tokens (cross-file limitation) — write the raw CSS value there instead
  (see `pages/gear/index.vue` table headers). Templates use the token fine.
- Adding a new `fontSize` token to `tailwind.config.js` requires a `yarn dev`
  restart (theme additions don't hot-reload); `@layer utilities` classes do.

## Background Layer Tokens (2026-06-23)

Dark-first elevation as **four mode-aware CSS-var tokens**, so one class works in
both light and dark — no more `bg-white dark:bg-zinc-900` pairs, and no more
near-black mismatches (the bug that made the changelog/gear sticky headers render
as visible boxes).

| token | light | dark | use |
|---|---|---|---|
| `bg-page` | `#fff` | `#000` | body / backdrop |
| `bg-sunken` | `#fff` | `#000` | recessed wells, code blocks |
| `bg-surface` | `#fff` | `#000` | **content shell, sticky headers** |
| `bg-raised` | zinc-100 | `#000` | cards, badges, hovers |

**OLED black (2026-10-05):** EJ chose all-black everywhere in dark mode — every
layer is `#000`; separate things with borders, not fills. (Previously an
elevation ladder: page #0a0a0a, sunken zinc-950, surface zinc-900, raised
zinc-800.) Hardcoded dark backgrounds were swept to black too; deliberately
left: inverted tooltips (dark in light mode), the flashcards app's card UI,
the dev HUD, and `dark:bg-zinc-800/NN` hover/selection tints.
Light mode is intentionally flat (only `raised` is tinted) — the hierarchy is a
dark-mode feature, matching the dark-first design.

### Where it lives
- **CSS vars**: `assets/css/global.css` — defined under BOTH `.dark` (the class
  `useDark()` sets) AND `@media (prefers-color-scheme: dark)`. Both are required:
  the `.dark` class isn't always present (e.g. pre-hydration), so the media query
  is the fallback. The site has no manual dark toggle — `useDark()` just syncs the
  class to OS preference.
- **Utilities**: `tailwind.config.js` `colors` maps `page/sunken/surface/raised`
  to the vars → `bg-surface`, `text-surface`, `border-surface`, etc. (adding/
  changing these needs a `yarn dev` restart — theme additions don't HMR).

### Rules
- **Use the token, not raw zinc**, for any background that should switch with the
  mode: `bg-surface` not `bg-white dark:bg-zinc-900`. A sticky/overlay element's
  bg must match the layer it sits on (content = `bg-surface`).
- **Do NOT tokenize**: bare `bg-zinc-900` with no `dark:` variant (inverted toasts
  / intentionally mode-independent dark elements — a token would whiten them in
  light), and `/opacity` variants like `dark:bg-zinc-900/50` (translucent panels;
  CSS-var colors don't take Tailwind opacity modifiers).

## YouTube → Umami Attribution (2026-09-11)

Put `https://ejfox.com/from-youtube/<videoId>?to=/blog/some-post` in a YouTube
card or description. The route 302s to `to` with
`utm_source=youtube&utm_medium=video&utm_campaign=<videoId>` appended — Umami
captures UTM params client-side already, so there's no server-side event and no
Umami credentials involved. `utm_campaign` carries the video id, so traffic
breaks down **per video** rather than lumping under one "youtube" source.

Filter the Umami dashboard on `utm_source=youtube`. Omitting `to` sends the
visitor to the homepage, still tagged.

**This route must never become an open redirect.** `to` is validated twice: the
input is rejected unless it's a single-leading-slash path, and — the part that
matters — the *emitted* Location is re-checked. Input validation alone is not
enough, because `new URL()` normalizes `.`/`..` segments afterwards and can
synthesize a leading `//` that was never in the input: `/..//evil.com` collapses
to `//evil.com`, which a browser resolves off-site. If you touch this route, keep
the output check.

### `/via/<source>` — profile/bio links (2026-10-03)

The generalised version, `server/routes/via/[source].get.ts`. Put
`https://ejfox.com/via/bluesky` in the Bluesky bio. It 302s to `/`, or to
`?to=/path`, and appends `utm_source=bluesky&utm_medium=profile`. Add
`?m=<medium>` to override the medium (for example `m=post`) and `?c=<campaign>`
to set `utm_campaign`. Both must be `[a-z0-9_-]`, up to 48 chars, or they are
ignored.

Allowed sources: bluesky, mastodon, x, github, youtube, linkedin, instagram,
newsletter, discord, threads, hn. Anything else still redirects, tagged
`utm_source=other`. It uses the same open-redirect protection as
/from-youtube: the input is checked, then the emitted Location is checked
again. If the output check fails, it falls back to `/?utm_…`. Keep both checks.

## Umami funnel events (2026-10-03)

Umami (`plugins/umami.client.js`) auto-tracks any element with
`data-umami-event="name"` + `data-umami-event-<prop>`. Programmatic events
live in `plugins/umami-events.client.ts`. Props carry hostnames, site paths
and slugs only, never PII. An element already tagged with
`data-umami-event` is skipped by the plugin, so clicks aren't double-counted.

| event | where | props |
|---|---|---|
| `newsletter-signup` | NewsletterSignup submit button | `location` (post-footer, dispatch-footer) |
| `dispatch-data-download` | DispatchReceipts data link | `slug` |
| `dispatch-source-click` | DispatchReceipts sources + claim sources | `host` |
| `dispatch-also-on` | Dispatch piece "Also on" links | `network`, `slug` |
| `consulting-book` | booking CTAs (consulting hero + sidebar + body, process, projects, support-links, next-available-slot) | `location`, `source` (first touch, added at click) |
| `nav-hire-me` | "Hire me" nav link and buttons (`utils/navigation.ts` `umamiEvent`) | `location` (sidebar-nav, mobile-nav, home, project-footer) |
| `project-case-study` | project-page link to its technical case study (`case-study:` frontmatter) | `project` |
| `project-hire-cta` | CTA at the end of a case study (/case-study/**) into /consulting | `project` |
| `consulting-booked` / `-rescheduled` / `-cancelled` | server-side, from the Cal.com webhook (`server/api/webhooks/calcom.post.ts` → `server/utils/umamiEvent.ts`); each is its own VPS-located session | `source`, `medium`, `campaign`, `landing` (first touch via booking metadata; `source=unknown` when the booking didn't come through a tagged link) |
| `nav-calendar` | links to /calendar: "Book a call" nav item, site footer, end of every blog post | `location` (sidebar-nav, mobile-nav, footer, post-footer) |
| `outbound` | any untagged link to another host (plugin) | `host` |
| `contact-email` | any `mailto:` link (plugin) | (none; never the address) |
| `rss-click` | any link to a `*.xml` feed (plugin) | `feed` (path) |
| `home-project` | a project link in the homepage index | `project` (slug) |
| `home-ambient` | live lines under the homepage text | `source` (route label) |
| `read-complete` | reader passes 85% of the content body on /blog/**, /dispatch/**, or /projects/** (IntersectionObserver sentinel, ≥10s on page, once per page view) | `path-type` (blog, dispatch, project) |

**umami-plus (2026-10-06).** `plugins/umami.client.js` also loads the shared
helper `https://umami-plus.tools.ejfox.com/umami-plus.js` (source and docs:
`chart-desk/infra/umami-plus/`), the 3.4 tracker with `data-performance`
(Web Vitals → Umami "Performance"), and `recorder.js` (heatmaps plus
strict-masked session replay; sampling is set in the Umami DB, not here). The
helper's own `outbound` / `rss-click` / `contact-email` are switched off because
the plugin above already sends them. It adds:

| event | when | props |
|---|---|---|
| `scroll-depth` | 25/50/75/100% of a scrollable page, once each per page view | `depth` |
| `engaged` | 30s and 120s of *active* time (tab visible, input in the last 20s) | `seconds` |
| `copy` | text copied (at most 10 per page) | `chars`, `code` (bool). Never the text. |
| `download` | link to a file extension or `[download]` | `ext`, `file`, `host` |
| `not-found` | `error.vue` rendered (`[data-not-found]`) | `path` |
| `search` | page loaded with `?q=` / `?query=` / `?search=` / `?s=`, or a search form submitted | `q`, `via` |
| (session data) | once per browser session, via `umami.identify` | `visitor` new/returning, `visits` bucket, `ref` class, `viewport` class, `theme` |

Bump `?v=` in `plugins/umami.client.js` after changing the helper (Cloudflare
caches it for hours).

Umami ignores headless/bot user agents. To verify in a test, check the
attributes and handlers, not database rows.

### First-touch → Cal.com (consulting pipeline)

`plugins/first-touch.client.ts` + `utils/firstTouch.ts`. On a browser's first
page load it stores `localStorage.ej_first_touch` =
`{source, medium, campaign, landing, ts}`, and never overwrites it.

- `source` is `utm_source` if present. Otherwise it's the referrer class: x,
  bluesky, mastodon, youtube, github, hn, search, else the bare referrer domain,
  else `direct`. Keep these classes in step with the funnel SQL.
- `landing` is the path only.

At click time, every cal.com booking link gets `utm_source/medium/campaign`
(Cal.com shows them on the booking) plus `metadata[utm_source|utm_medium|utm_campaign|landing]`
(returned to `/api/webhooks/calcom` as `payload.metadata.*` and logged in
`data/calcom-events.jsonl`). The inline embeds get the same params:
`utils/calEmbed.ts` for /calendar and /ff, and `pages/consulting.vue`.
Rendered HTML stays clean, because the params are added in the browser, not
in SSR.

## Key Design Principles

1. **Delete-Driven Development**: Remove complexity, don't add it
2. **Static Generation**: Prefer build-time processing over runtime complexity
3. **Journalist Pyramid**: Most important/frequent data first (tags, content)
4. **Type Safety**: Full TypeScript coverage with strict checking
5. **Boring Infra**: pm2 + GH Actions deploys. No containers, no orchestration. The site is a single Node process — read its logs, reload it, move on.
6. **Tuftian Data Density**: Maximum data-ink ratio, minimal chrome
7. **8px Baseline Grid**: Consistent vertical rhythm throughout typography
8. **Dark-First Design**: Primary dark theme with zinc color palette

## Component Kitchen Sink (`/kitchen-sink`)

Private, in-house Storybook for browsing **every** reusable component live. Hidden
like `/ff` — `layout:false`, `ssr:false`, `noindex` (in-page meta + `X-Robots-Tag`
in `nuxt.config.ts` routeRules), not in nav or sitemap. Anyone with the link can
view it; it's a dev tool.

- **Page**: `pages/kitchen-sink.vue` — single-column list + persistent preview pane.
- **Stories (mock props)**: `utils/kitchenSinkStories.js` — keyed by component base
  name (filename without dir / `.client` / `.server` / `.vue`). Each entry is an
  array of variants `{ name, props, wrapper?, slot? }`. `wrapper: 'table'` renders
  `<tr>` components inside a table; `slot` fills the default slot.
- **Renderer**: `components/dev/StoryRenderer.vue` — per-preview error boundary +
  `<Suspense>` so async-setup (useFetch) components resolve. `components/dev/` is
  excluded from the catalog.
- **Catalog**: built from `import.meta.glob('../components/**/*.vue')`; canonical
  names match Nuxt's auto-import (e.g. `ui/AnimatedNumber` → `UiAnimatedNumber`).

**URL controls** (HMR-friendly — a reload lands back on the same component):
`?c=<CanonicalName>` pins one, `&v=<n>` selects a variant, `&focus=1` hides the
list, `&gallery=1` shows the contact-sheet grid (QA sweep). The `link` button
copies the exact deep-link.

**Adding/maintaining stories**: when you add a component, add a story for it. The
header shows an amber "N missing a story" count and dev console warns about missing
stories AND orphaned story keys (renamed/removed components). Components that fetch
their own data (Webmentions, NextAvailableSlot) or are invisible overlays
(WebVitalsReporter, ScrollIndicator) preview as
empty by design — that's expected, not broken.

---

_This file provides AI assistants with architectural context for the EJ Fox website project. For human-readable documentation, see README.md_

## VueUse Best Practices (2025-12-04)

**Always prefer VueUse composables over manual lifecycle hooks**

When working with:

- **Element sizing**: Use `useElementSize()` instead of manual `onMounted` + resize listeners
- **Window events**: Use `useEventListener()` instead of manual addEventListener
- **Async data**: Use `useAsyncState()` for cleaner async handling
- **Scroll**: Use `useScroll()` instead of scroll event listeners
- **Breakpoints**: Use `useBreakpoints()` for responsive logic

### Why?

- Handles SSR/hydration edge cases automatically
- Works correctly with async parent components (`await useAsyncData`)
- Auto-cleanup on unmount
- Type-safe and battle-tested

### Example: Element Sizing

```vue
<!-- ❌ BAD: Manual lifecycle hooks -->
<script setup>
const container = ref(null)
const width = ref(0)
onMounted(() => {
  width.value = container.value.offsetWidth
  window.addEventListener('resize', handleResize)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
})
</script>

<!-- ✅ GOOD: VueUse composable -->
<script setup>
import { useElementSize } from '@vueuse/core'
const container = ref(null)
const { width } = useElementSize(container)
</script>
```
