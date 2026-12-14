# Hand-drawn asset kit

Notebook marginalia — arrows, circled numbers, magnitude badges, boxes, numerals,
number-words, letters, textures — scanned, traced in Illustrator, and turned into
inline components.

## Using it

```vue
<HandDrawn name="circled-3" />                <!-- inline, tracks the text size -->
<HandDrawn name="arrow-right-long" size="2rem" />
<HandDrawn name="badge-10k" size="4rem" title="10,000 plays" />  <!-- title => exposed as an image -->
<HandDrawn name="box-xl" stretch />           <!-- frame that fills its parent -->
<HandDrawnFrame name="box-xl" draw>…</HandDrawnFrame> <!-- callout / pull-quote wrapper (masked draw-in) -->
<HandDrawnMorph :cycle="['star-4pt', 'star-5pt', 'star-6pt']" trigger="click" size="2rem" />
```

- Renders **inline SVG** and inherits `currentColor`, so it adapts to dark mode and
  sits in a sentence like a glyph. Set the color via normal CSS (`class="text-rose-500"`).
- Omit `size` to render at **100% native sheet scale** (`HAND_DRAWN_SCALE = 0.65`, keeping identical pen weight and original proportions across all marks). Use `:scale="0.8"` for proportional scaling, or pass `size` to pin a specific height.
- Add `draw` to `<HandDrawn>`, `<HandDrawnMark>`, `<HandDrawnFrame>`, or `<HandDrawnAnnotation>` for a one-shot scroll-triggered pen reveal (`animejs` `svg.createDrawable()` over an SVG mask; skipped under `prefers-reduced-motion`).
- Use `<HandDrawnMorph>` (`animejs` `svg.morphTo()`) to tween smoothly between single-contour marks reactively (`:name`) or via `:cycle` on `hover`/`click`.
- Reusable helpers live in `utils/handDrawn.ts`: `circledNumberAsset(n, bold)`, `wordNumberAsset(n)`, `magnitudeBadgeAsset(value)`, `stippleMark(index)`, `resolveDrawGesture(asset, mode)`, and `buildDrawMaskPath(asset, gesture)`.
- Browse the whole library + integration demos at **`/hand-drawn`**.

## Using them organically (three hooks)

**1. In prose — the `:hd`, `:hd-mark`, and `:hd-under` directives** (build-time, like `:prediction` / `::gear`):

```md
The deploy is just pm2 reload :hd{name="arrow-bend-down-right"} read the logs.
Big year :hd[record]{name="badge-100k" size="3rem"}.
We moved to :hd-mark[one node process] and it is gloriously :hd-under[boring].
```

`remarkHandDrawn` turns them into `<span data-hd="…">` / `<span data-hd-mark="…">`;
`plugins/hand-drawn.client.ts` swaps in the SVG. After editing markdown, run `yarn blog:process`.

**2. Automatic — no new syntax.** `plugins/hand-drawn.client.ts` upgrades existing
markup inside `.blog-post-content`: footnote markers ¹²³ and desktop sidenote prefixes →
circled numbers ①②③ (1–12), and `<hr>` (`---`) → a hand-drawn divider. Old posts get it for free.

**3. On charts — `<HandDrawnAnnotation>`.** Point / circle / label coordinates over
any viz (SVG or canvas). Put it in a `position:relative` wrapper; use **%** for x/y
so marks track a responsively-scaled chart.

```vue
<div class="relative">
  <MyChart />
  <HandDrawnAnnotation x="67%" y="14%" name="arrow-down" label="all-time high" />
  <HandDrawnAnnotation x="40%" y="55%" name="circle-md" size="3rem" class="text-amber-500" />
</div>
```

`rotate`/`flipX` aim arrows; `anchor` ("center" | "tip" | "tail") sets how (x,y) maps to the mark.

## How it works (and how to add assets)

Each asset is just a **viewBox rectangle** into `master.svg`'s coordinate space, so a
new asset is four numbers. The build gives every asset its own group in
`public/hand-drawn/sprite.svg`, `<g id="hd-<name>">`, holding only the paths whose
bbox overlaps its rectangle (coordinates untouched). The component injects the sprite
once, then every `<HandDrawn>` is an `<svg :viewBox><use href="#hd-<name>"/></svg>`.

**Never point marks at one shared group of all 962 paths.** A `<use>` clones its whole
target, so /hand-drawn's ~470 marks cloned ~450k paths and crashed Safari (fixed
2026-12-07). Now they clone ~1,250.

Files:

| file | role |
|------|------|
| `master.svg` | source art (traced sheet) — source of truth |
| `catalog.json` | **the curated taxonomy** — `{name,group,sub,desc,x,y,w,h}` per asset |
| `CATALOG.md` | human-readable listing of every shape, grouped (generated) |
| `element-bboxes.csv` | raw per-element `x,y,w,h` from the browser `getBBox()` — provenance for the rects |
| `leaf-bboxes.json` | **generated** by `measureHandDrawn.mjs` — bbox of every path/text, used to split the sprite per asset |
| `manifest.json` | **generated** — the catalog padded + carried into the app |
| `../../public/hand-drawn/sprite.svg` | **generated** — recolored per-asset geometry groups |

To add or rename an asset: find its region in `element-bboxes.csv` (or eyeball x/y/w/h
against `master.svg`), add/edit a line in `catalog.json`, then:

```bash
node scripts/author/buildHandDrawn.mjs   # rewrites manifest.json + sprite.svg
```

Changed `master.svg` itself? Run `node scripts/author/measureHandDrawn.mjs` first (headless
system Chrome) to refresh `leaf-bboxes.json`; the build refuses a stale one.

Groups (and their subgroups):

- **arrows** — straight · curved · bent · special · study
- **circled** — thin · bold  (circled numbers ①–⑫)
- **numbers** — display · script · teens
- **magnitudes** — text (100…100k) · badge (circled 1k/10k/100k)
- **boxes** — rect · square
- **circles** — ring · dot
- **letters** — set (A–Z) · circled · boxed
- **words** — cardinal (ONE–TEN)
- **textures** — star · fill (stipple/blobs) · divider · marks
