<!--
  @file atlas.vue
  @description /atlas: Valley Atlas, a full-screen MapLibre map of the Hudson
    Valley. Overlays: /api/atlas (rides, OSM places, repeaters) plus the layer
    modules in utils/atlas/layers/* (most fetch their own /api/atlas/* route;
    notes and records import data/atlas/*.json).
    Story mode reads data/atlas/story.json. Client-only (`ssr: false` in
    nuxt.config.ts routeRules), noindex, layout: false.
  @gotchas Private layers only load when /api/atlas/private/status says this
    browser unlocked private mode (cookie; /api/atlas/lock clears it). Layer
    toggles find map layers by id, so LAYERS[].ids must match addLayer ids.
-->
<script setup lang="ts">
// ── Setup ───────────────────────────────────────────────────
// Valley Atlas v0 — one map of the Hudson Valley, layered from things already
// built: terrain, the published rides, OSM water/shelter/emergency points, and
// the repeater list. Hidden like /kitchen-sink until I sign off.
import * as maplibregl from 'maplibre-gl'
// MapLibre v6 finds its worker by a relative URL that bundlers don't emit,
// so let Vite bundle the worker (with its shared chunk) and pass the URL in
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import mlcontour from 'maplibre-contour'
import { Protocol } from 'pmtiles'
import { layers as basemapLayers, namedFlavor } from '@protomaps/basemaps'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { AtlasLayerModule } from '~/utils/atlas/types'
import { recordsLayer } from '~/utils/atlas/layers/records'
import { coverageLayer } from '~/utils/atlas/layers/coverage'
import { liveLayer, stopLive } from '~/utils/atlas/layers/live'
import { newsLayer } from '~/utils/atlas/layers/news'
import { revolutionLayer } from '~/utils/atlas/layers/revolution'
import { shipsLayer } from '~/utils/atlas/layers/ships'
import { camerasLayer } from '~/utils/atlas/layers/cameras'
import { remediationLayer } from '~/utils/atlas/layers/remediation'
import { privateLayer } from '~/utils/atlas/layers/private'
import { notesLayer } from '~/utils/atlas/layers/notes'
import story from '~/data/atlas/story.json'
import { useEventListener, usePreferredReducedMotion } from '@vueuse/core'

definePageMeta({ layout: false })
useHead({
  title: 'Valley Atlas',
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
})

// No API keys anywhere. Basemap: a Hudson Valley extract of the Protomaps
// planet build (zoom 0–14, overzoomed past that), served from R2 with HTTP
// range requests. Terrain: the open AWS Terrarium elevation tiles.
const BASEMAP_URL =
  'https://pub-d198c0af42af471bb2e755ad4a268050.r2.dev/basemap/hudson-valley-20260930.pmtiles'
const TERRAIN_URL =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
// Fonts + sprites mirrored from protomaps/basemaps-assets into the same
// bucket. Only the Latin glyph ranges are mirrored (labels are English),
// so a rare non-Latin glyph renders blank rather than breaking the map.
const ASSETS = 'https://pub-d198c0af42af471bb2e755ad4a268050.r2.dev/assets'

// The vulpes palette (my device/terminal identity), not the site tokens:
// the atlas is dark-only and styles itself in scoped CSS below.
const VULPES = {
  ground: '#0c0a0d',
  magenta: '#e60067',
  teal: '#6eedf7',
  ink: '#e9e4e7',
  muted: '#80767d',
}

// ── Layer toggles ───────────────────────────────────────────
// Each toggle names the map layers it controls; `count` fills in once data loads
const LAYERS = reactive([
  {
    key: 'terrain',
    label: 'Terrain',
    color: VULPES.muted,
    on: true,
    ids: ['hillshade', 'contour-lines', 'contour-labels'],
    count: null as number | null,
  },
  {
    key: 'rides',
    label: 'Rides',
    color: VULPES.magenta,
    on: true,
    ids: ['rides'],
    count: null as number | null,
  },
  {
    key: 'water',
    label: 'Drinking water',
    color: VULPES.teal,
    on: true,
    ids: ['place-water'],
    count: null as number | null,
  },
  {
    key: 'shelter',
    label: 'Shelters',
    color: '#b89cff',
    on: false,
    ids: ['place-shelter'],
    count: null as number | null,
  },
  {
    key: 'hospital',
    label: 'Hospitals',
    color: '#ffffff',
    on: true,
    ids: ['place-hospital'],
    count: null as number | null,
  },
  {
    key: 'fire',
    label: 'Fire stations',
    color: '#ffb547',
    on: false,
    ids: ['place-fire'],
    count: null as number | null,
  },
  {
    key: 'trailhead',
    label: 'Trailheads',
    color: '#8fe388',
    on: true,
    ids: ['place-trailhead'],
    count: null as number | null,
  },
  {
    key: 'viewpoint',
    label: 'Viewpoints',
    color: '#c9c2c6',
    on: false,
    ids: ['place-viewpoint'],
    count: null as number | null,
  },
  {
    key: 'repeaters',
    label: 'Repeaters',
    color: VULPES.magenta,
    on: true,
    ids: ['repeaters', 'repeater-labels'],
    count: null as number | null,
  },
])

// Layer modules (utils/atlas/layers/*): each adds its own sources, layers
// and popups, and contributes legend rows below the built-in ones
const MODULES: AtlasLayerModule[] = [
  notesLayer,
  recordsLayer,
  { ...liveLayer, dispose: stopLive },
  coverageLayer,
  shipsLayer,
  newsLayer,
  camerasLayer,
  remediationLayer,
  revolutionLayer,
  privateLayer,
]

// ── State ───────────────────────────────────────────────────
const mapEl = ref<HTMLDivElement | null>(null)
const is3d = ref(false)
const privateMode = ref(false)

// Story mode: chapters from data/atlas/story.json fly the camera place to place
const chapters = story.chapters
const storyIdx = ref<number | null>(null)
const chapter = computed(() =>
  storyIdx.value === null ? null : chapters[storyIdx.value]
)
const reducedMotion = usePreferredReducedMotion()
let map: maplibregl.Map | null = null
const error = ref('')

// Popups use setHTML, and feature properties come from OSM / listings data,
// so every interpolated value goes through this.
const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!
  )

// Popup body for a repeater: the numbers you'd program a radio with, then
// the note and where the listing came from
const repeaterHtml = (p: Record<string, string>) => {
  const prog = [
    `${p.freq} MHz`,
    p.duplex && p.offset ? `${p.duplex}${p.offset}` : '',
    p.tone ? `PL ${p.tone}` : '',
    p.mode && p.mode !== 'FM' ? p.mode : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const src = p.source
    ? `<br><a href="${escapeHtml(p.source)}" target="_blank" rel="noopener">source</a>`
    : ''
  return `${escapeHtml(prog)}${p.notes ? `<br>${escapeHtml(p.notes)}` : ''}${src}`
}

// ── Map helpers ─────────────────────────────────────────────
// getLayer guard: toggles can exist before their layers do (data still
// loading, or a module that failed), and setLayoutProperty throws on a miss.
const applyVisibility = () => {
  if (!map) return
  for (const l of LAYERS)
    for (const id of l.ids)
      if (map.getLayer(id))
        map.setLayoutProperty(id, 'visibility', l.on ? 'visible' : 'none')
}
watch(() => LAYERS.map((l) => l.on), applyVisibility)

// The Protomaps dark flavor, pulled toward the vulpes palette
const vulpesFlavor = {
  ...namedFlavor('dark'),
  background: VULPES.ground,
  earth: '#110e12',
  water: '#0f2a30',
  wood_a: '#121512',
  wood_b: '#121512',
  park_a: '#131613',
  park_b: '#131613',
}

// 3D: drape the map over real terrain and tilt the camera
const set3d = (on: boolean, animate = true) => {
  if (!map) return
  is3d.value = on
  map.setTerrain(on ? { source: 'dem3d', exaggeration: 2.2 } : null)
  map.setSky({
    'sky-color': VULPES.ground,
    'horizon-color': '#24121c',
    'fog-color': VULPES.ground,
    'sky-horizon-blend': 0.6,
    'horizon-fog-blend': 0.5,
    'fog-ground-blend': on ? 0.4 : 1,
  })
  // animate=false: the caller (story chapters) moves the camera itself
  if (!animate) return
  if (on && map.getPitch() < 30) map.easeTo({ pitch: 62, duration: 900 })
  if (!on) map.easeTo({ pitch: 0, bearing: 0, duration: 700 })
}

// ── Story mode ──────────────────────────────────────────────
const goChapter = (i: number) => {
  if (!map || i < 0 || i >= chapters.length) return
  storyIdx.value = i
  const c = chapters[i]
  // Chapters only turn layers on, never off, so a reader's own toggles survive
  for (const l of LAYERS) if (c.layers?.includes(l.key)) l.on = true
  const tilt = (c.camera.pitch ?? 0) > 0
  if (tilt !== is3d.value) set3d(tilt, false)
  const camera = {
    center: c.camera.center as [number, number],
    zoom: c.camera.zoom,
    pitch: c.camera.pitch ?? 0,
    bearing: c.camera.bearing ?? 0,
  }
  if (reducedMotion.value === 'reduce') map.jumpTo(camera)
  else map.flyTo({ ...camera, duration: 4500, essential: true })
}
const closeStory = () => (storyIdx.value = null)

useEventListener('keydown', (e: KeyboardEvent) => {
  if (storyIdx.value === null) return
  if (e.key === 'ArrowRight') goChapter(storyIdx.value + 1)
  else if (e.key === 'ArrowLeft') goChapter(storyIdx.value - 1)
  else if (e.key === 'Escape') closeStory()
})

// ── Map init ────────────────────────────────────────────────
onMounted(async () => {
  maplibregl.setWorkerUrl(maplibreWorkerUrl)
  const pmtiles = new Protocol()
  maplibregl.addProtocol('pmtiles', pmtiles.tile)
  // maplibre-contour: computes contour lines from the DEM tiles in a worker
  const dem = new mlcontour.DemSource({
    url: TERRAIN_URL,
    encoding: 'terrarium',
    maxzoom: 13,
    worker: true,
  })
  dem.setupMaplibre(maplibregl)

  map = new maplibregl.Map({
    container: mapEl.value!,
    style: {
      version: 8,
      glyphs: `${ASSETS}/fonts/{fontstack}/{range}.pbf`,
      sprite: `${ASSETS}/sprites/v4/dark`,
      sources: {
        protomaps: {
          type: 'vector',
          url: `pmtiles://${BASEMAP_URL}`,
          attribution:
            '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org">OpenStreetMap</a>',
        },
      },
      layers: basemapLayers('protomaps', vulpesFlavor, { lang: 'en' }),
    },
    maxZoom: 17,
    maxPitch: 75, // the default 60 rejects tilted share links
    center: [-73.97, 41.6],
    zoom: 9.2,
    hash: true, // position lives in the URL, so a view can be shared
    // Roughly the basemap extract's extent; past it there are no tiles
    maxBounds: [
      [-75.6, 40.7],
      [-72.6, 42.9],
    ],
    attributionControl: {
      compact: true,
      customAttribution: 'Terrain: Mapzen/AWS Terrarium',
    },
  })
  // Dev only: lets a console or headless test query the live map
  if (import.meta.dev) {
    ;(window as unknown as { __atlas: maplibregl.Map }).__atlas = map
  }
  map.addControl(
    new maplibregl.NavigationControl({ visualizePitch: true }),
    'top-right'
  )
  map.addControl(
    new maplibregl.ScaleControl({ unit: 'imperial' }),
    'bottom-right'
  )

  // Start the overlay fetch now, but attach 'load' synchronously and await
  // the data inside it: MapLibre doesn't replay 'load' to late listeners, so
  // awaiting first would drop every overlay whenever the style won the race.
  const dataPromise = $fetch<any>('/api/atlas').catch(() => null)

  map.on('load', async () => {
    const m = map!
    // Overlays insert below the first symbol layer so place labels stay on top
    const beforeLabels = m
      .getStyle()
      .layers.find((l) => l.type === 'symbol')?.id

    m.addSource('dem', {
      type: 'raster-dem',
      tiles: [TERRAIN_URL],
      tileSize: 256,
      maxzoom: 15,
      encoding: 'terrarium',
    })
    // A separate DEM source for 3D terrain, as MapLibre recommends
    m.addSource('dem3d', {
      type: 'raster-dem',
      tiles: [TERRAIN_URL],
      tileSize: 256,
      maxzoom: 14,
      encoding: 'terrarium',
    })
    m.addLayer(
      {
        id: 'hillshade',
        type: 'hillshade',
        source: 'dem',
        paint: {
          'hillshade-shadow-color': '#000000',
          'hillshade-highlight-color': '#3a2a35',
          'hillshade-accent-color': '#1a1218',
          'hillshade-exaggeration': 0.45,
        },
      },
      beforeLabels
    )

    m.addSource('contours', {
      type: 'vector',
      tiles: [
        dem.contourProtocolUrl({
          multiplier: 3.28084, // feet
          // zoom → [minor, major] contour interval in feet; major lines are
          // level 1 (drawn brighter, and the only ones labelled)
          thresholds: {
            10: [500, 1000],
            11: [200, 1000],
            12: [100, 500],
            14: [50, 200],
            15: [20, 100],
          },
          elevationKey: 'ele',
          levelKey: 'level',
          contourLayer: 'contours',
        }),
      ],
      maxzoom: 15,
    })
    m.addLayer(
      {
        id: 'contour-lines',
        type: 'line',
        source: 'contours',
        'source-layer': 'contours',
        // Terrarium includes river bathymetry; skip sea level and below
        filter: ['>', ['get', 'ele'], 0],
        paint: {
          'line-color': VULPES.teal,
          'line-opacity': ['case', ['==', ['get', 'level'], 1], 0.42, 0.16],
          'line-width': ['case', ['==', ['get', 'level'], 1], 0.9, 0.5],
        },
      },
      beforeLabels
    )
    m.addLayer({
      id: 'contour-labels',
      type: 'symbol',
      source: 'contours',
      'source-layer': 'contours',
      filter: ['all', ['>', ['get', 'level'], 0], ['>', ['get', 'ele'], 0]],
      layout: {
        'symbol-placement': 'line',
        'text-size': 10,
        'text-field': ['concat', ['number-format', ['get', 'ele'], {}], ' ft'],
        'text-font': ['Noto Sans Medium'],
      },
      paint: {
        'text-color': VULPES.teal,
        'text-opacity': 0.8,
        'text-halo-color': VULPES.ground,
        'text-halo-width': 1,
      },
    })

    // ── Built-in overlays (/api/atlas) ──
    const data = await dataPromise
    if (data) {
      m.addSource('rides', { type: 'geojson', data: data.rides })
      m.addLayer({
        id: 'rides',
        type: 'line',
        source: 'rides',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': VULPES.magenta,
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.4, 13, 3],
          'line-opacity': 0.85,
        },
      })

      // One 'places' source, one filtered circle layer per category (`cat`)
      m.addSource('places', { type: 'geojson', data: data.places })
      for (const l of LAYERS) {
        if (
          ![
            'water',
            'shelter',
            'hospital',
            'fire',
            'trailhead',
            'viewpoint',
          ].includes(l.key)
        )
          continue
        l.count = data.places.features.filter(
          (f: any) => f.properties.cat === l.key
        ).length
        m.addLayer({
          id: `place-${l.key}`,
          type: 'circle',
          source: 'places',
          filter: ['==', ['get', 'cat'], l.key],
          paint: {
            'circle-color': l.color,
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              8,
              l.key === 'hospital' ? 4 : 2.2,
              14,
              6,
            ],
            'circle-stroke-color': VULPES.ground,
            'circle-stroke-width': 1,
          },
        })
      }

      m.addSource('repeaters', { type: 'geojson', data: data.repeaters })
      m.addLayer({
        id: 'repeaters',
        type: 'circle',
        source: 'repeaters',
        paint: {
          'circle-color': VULPES.ground,
          'circle-stroke-color': VULPES.magenta,
          'circle-stroke-width': 2,
          'circle-radius': 7,
        },
      })
      m.addLayer({
        id: 'repeater-labels',
        type: 'symbol',
        source: 'repeaters',
        minzoom: 10,
        layout: {
          'text-field': ['concat', ['get', 'name'], '\n', ['get', 'freq']],
          'text-size': 11,
          'text-offset': [0, 1.6],
          'text-font': ['Noto Sans Medium'],
        },
        paint: {
          'text-color': VULPES.magenta,
          'text-halo-color': VULPES.ground,
          'text-halo-width': 1.2,
        },
      })

      LAYERS.find((l) => l.key === 'rides')!.count = data.rides.features.length
      LAYERS.find((l) => l.key === 'repeaters')!.count =
        data.repeaters.features.length

      const clickable = [
        'rides',
        'repeaters',
        ...LAYERS.filter((l) => l.ids[0].startsWith('place-')).map(
          (l) => l.ids[0]
        ),
      ]
      for (const id of clickable) {
        m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'))
        m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''))
        m.on('click', id, (e) => {
          const f = e.features?.[0]
          if (!f) return
          const p = f.properties as Record<string, string>
          const title = p.title || p.name || p.cat
          const sub =
            id === 'rides'
              ? `<a href="/rides/${escapeHtml(p.slug)}">ride →</a>`
              : id === 'repeaters'
                ? repeaterHtml(p)
                : escapeHtml(p.cat)
          new maplibregl.Popup({ closeButton: false, className: 'atlas-popup' })
            .setLngLat(e.lngLat)
            .setHTML(`<strong>${escapeHtml(title)}</strong><br>${sub}`)
            .addTo(m)
        })
      }
    } else {
      error.value = 'Overlay data failed to load'
    }

    // ── Layer modules ──
    // Shared helpers handed to each module's add()
    const ctx = {
      beforeLabels,
      escapeHtml,
      popup: (lngLat: maplibregl.LngLatLike, html: string) =>
        new maplibregl.Popup({ closeButton: false, className: 'atlas-popup' })
          .setLngLat(lngLat)
          .setHTML(html)
          .addTo(m),
    }
    privateMode.value = await $fetch<{ private: boolean }>(
      '/api/atlas/private/status'
    )
      .then((r) => r.private)
      .catch(() => false)
    const modules = MODULES.filter((mod) => !mod.private || privateMode.value)
    // Sequential, each in its own try: one failing module (a dead upstream
    // API) logs and is skipped instead of taking the rest of the map down.
    for (const mod of modules) {
      for (const t of mod.toggles) LAYERS.push({ ...t, count: null })
      try {
        const counts = await mod.add(m, ctx)
        for (const l of LAYERS) if (l.key in counts) l.count = counts[l.key]
      } catch (err) {
        console.error('[atlas] layer module failed', mod.toggles[0]?.key, err)
      }
    }
    applyVisibility()

    // A shared link with a tilt opens in 3D
    if (m.getPitch() > 0) set3d(true)
  })
})

// ── Teardown ────────────────────────────────────────────────
// dispose() stops polling timers (the live layer's setInterval) before the map goes
onBeforeUnmount(() => {
  for (const mod of MODULES) mod.dispose?.()
  map?.remove()
})
</script>

<template>
  <div class="atlas">
    <div ref="mapEl" class="map" />
    <!-- ── Side panel: title, story, 2D/3D, layer toggles ─────────── -->
    <aside class="panel">
      <p class="eyebrow">Hudson Valley · v0</p>
      <h1>Valley Atlas</h1>
      <p class="dek">
        Terrain, rides, records, radio, the river and the trains on one map
      </p>
      <button
        id="story-start"
        type="button"
        class="story-start"
        @click="goChapter(0)"
      >
        ▶ Story · {{ story.title }}
      </button>
      <div class="modes" role="group" aria-label="View">
        <button
          id="view-2d"
          type="button"
          :aria-pressed="!is3d"
          @click="set3d(false)"
        >
          2D
        </button>
        <button
          id="view-3d"
          type="button"
          :aria-pressed="is3d"
          @click="set3d(true)"
        >
          3D terrain
        </button>
      </div>
      <ul class="layers">
        <li v-for="l in LAYERS" :key="l.key">
          <label>
            <input :id="`layer-${l.key}`" v-model="l.on" type="checkbox" />
            <span class="swatch" :style="{ background: l.color }" />
            <span class="name">{{ l.label }}</span>
            <span class="count">{{ l.count ?? '' }}</span>
          </label>
        </li>
      </ul>
      <p v-if="privateMode" class="private">
        Private mode ·
        <a href="/api/atlas/lock">lock</a>
      </p>
      <p v-if="error" class="error">{{ error }}</p>
      <p class="fine">
        Points: OpenStreetMap (snapshot). Rides: published only,
        privacy-trimmed. Repeaters: club, ARRL ARES and nyrepeaters.com
        listings, cross-checked with
        <a href="https://www.repeaterbook.com/" target="_blank" rel="noopener"
          >RepeaterBook</a
        >. Sites are approximate, so verify before you key up. Overlook Mountain
        coverage uses
        <a
          href="https://www.repeaterbook.com/repeaters/details.php?state_id=36&amp;ID=11855"
          target="_blank"
          rel="noopener"
          >RepeaterBook's site and coordinates</a
        >
      </p>
    </aside>

    <!-- ── Story card ─────────── -->
    <section v-if="chapter" class="story" aria-live="polite">
      <p class="story-meta">
        {{ storyIdx! + 1 }} / {{ chapters.length }} · {{ chapter.place }}
      </p>
      <h2>{{ chapter.title }}</h2>
      <p class="story-body">{{ chapter.body }}</p>
      <p v-if="chapter.quote" class="story-quote">
        “{{ chapter.quote }}”
        <a v-if="chapter.url" :href="chapter.url">EJ, on ejfox.com ↗</a>
      </p>
      <nav class="story-nav">
        <button
          id="story-prev"
          type="button"
          :disabled="storyIdx === 0"
          @click="goChapter(storyIdx! - 1)"
        >
          ← Back
        </button>
        <button id="story-close" type="button" @click="closeStory">
          Close
        </button>
        <button
          id="story-next"
          type="button"
          :disabled="storyIdx === chapters.length - 1"
          @click="goChapter(storyIdx! + 1)"
        >
          Next →
        </button>
      </nav>
    </section>
  </div>
</template>

<style scoped>
/* ── Shell + panel ──────── */
.atlas {
  position: fixed;
  inset: 0;
  background: #0c0a0d;
  color: #e9e4e7;
}
.map {
  position: absolute;
  inset: 0;
}
.panel {
  position: absolute;
  top: calc(env(safe-area-inset-top, 0px) + 16px);
  left: 16px;
  width: min(260px, calc(100vw - 32px));
  max-height: calc(100% - 32px);
  overflow-y: auto;
  padding: 16px;
  background: rgb(12 10 13 / 0.88);
  border: 1px solid #2a2228;
  backdrop-filter: blur(6px);
  font-family: ui-monospace, 'SF Mono', Menlo, monospace;
}
.eyebrow {
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #6eedf7;
}
h1 {
  font-family: 'Vault Alarm', 'Helvetica Neue', Arial, sans-serif;
  font-size: 28px;
  line-height: 1;
  margin: 8px 0 6px;
}
.dek {
  font-family: Georgia, serif;
  font-style: italic;
  font-size: 13px;
  color: #b9b0b6;
  margin-bottom: 12px;
}
.story-start {
  width: 100%;
  margin-bottom: 10px;
  padding: 9px 10px;
  text-align: left;
  font:
    12px/1.3 ui-monospace,
    'SF Mono',
    Menlo,
    monospace;
  color: #0c0a0d;
  background: #e60067;
  border: 0;
  cursor: pointer;
}
.story-start:focus-visible {
  outline: 2px solid #6eedf7;
  outline-offset: 2px;
}
/* ── Story card ──────── */
.story {
  position: absolute;
  left: 50%;
  bottom: calc(env(safe-area-inset-bottom, 0px) + 28px);
  transform: translateX(-50%);
  width: min(560px, calc(100vw - 32px));
  max-height: 46vh;
  overflow-y: auto;
  padding: 18px 20px 14px;
  background: rgb(12 10 13 / 0.92);
  border: 1px solid #2a2228;
  border-top: 2px solid #e60067;
  backdrop-filter: blur(6px);
}
.story-meta {
  font:
    10px/1 ui-monospace,
    'SF Mono',
    Menlo,
    monospace;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #6eedf7;
}
.story h2 {
  font-family: 'Vault Alarm', 'Helvetica Neue', Arial, sans-serif;
  font-size: 26px;
  line-height: 1.05;
  margin: 8px 0 8px;
}
.story-body {
  font:
    15px/1.55 Georgia,
    serif;
  color: #d8d1d6;
}
.story-quote {
  margin: 12px 0 0;
  padding-left: 12px;
  border-left: 2px solid #e60067;
  font:
    italic 15px/1.5 Georgia,
    serif;
  color: #fff;
}
.story-quote a {
  display: block;
  margin-top: 6px;
  font:
    normal 11px ui-monospace,
    'SF Mono',
    Menlo,
    monospace;
  color: #6eedf7;
}
.story-nav {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 14px;
}
.story-nav button {
  font:
    11px/1 ui-monospace,
    'SF Mono',
    Menlo,
    monospace;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 8px 12px;
  color: #e9e4e7;
  background: transparent;
  border: 1px solid #2a2228;
  cursor: pointer;
}
.story-nav button:disabled {
  opacity: 0.35;
  cursor: default;
}
.story-nav button:focus-visible {
  outline: 2px solid #e60067;
  outline-offset: 2px;
}
@media (max-width: 640px) {
  .panel {
    max-height: 40vh;
  }
}
/* ── View modes + layer list ──────── */
.modes {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
}
.modes button {
  flex: 1;
  font:
    11px/1 ui-monospace,
    'SF Mono',
    Menlo,
    monospace;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 7px 8px;
  color: #b9b0b6;
  background: transparent;
  border: 1px solid #2a2228;
  cursor: pointer;
}
.modes button[aria-pressed='true'] {
  color: #0c0a0d;
  background: #6eedf7;
  border-color: #6eedf7;
}
.modes button:focus-visible {
  outline: 2px solid #e60067;
  outline-offset: 2px;
}
.layers {
  display: grid;
  gap: 4px;
  font-size: 12px;
}
.layers label {
  display: grid;
  grid-template-columns: auto 10px 1fr auto;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  padding: 2px 0;
}
.layers input {
  accent-color: #e60067;
}
.swatch {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.count {
  color: #80767d;
  font-variant-numeric: tabular-nums;
}
.private {
  margin-top: 10px;
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #e60067;
}
.private a {
  color: inherit;
}
.error {
  margin-top: 10px;
  font-size: 12px;
  color: #ff3d8b;
}
.fine {
  margin-top: 12px;
  font-size: 10px;
  line-height: 1.5;
  color: #80767d;
}
/* ── Popups: :deep because MapLibre mounts them outside this component ──────── */
:deep(.atlas-popup .maplibregl-popup-content) {
  background: #0c0a0d;
  color: #e9e4e7;
  border: 1px solid #2a2228;
  font:
    12px/1.5 ui-monospace,
    'SF Mono',
    Menlo,
    monospace;
  max-width: 260px;
}
:deep(.atlas-popup .maplibregl-popup-tip) {
  border-top-color: #2a2228;
}
:deep(.atlas-popup a) {
  color: #6eedf7;
}
@media print {
  .panel {
    background: #fff;
    color: #000;
    border-color: #000;
  }
  .layers input {
    display: none;
  }
}
</style>
