# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A macOS desktop experience recreated in the browser as a personal portfolio site. Built with **Svelte 5** (runes), **TypeScript**, and **Vite**. Hosted on **Plesk on web-prod**: **https://www.bonis.de** (live) and **https://staging.bonis.de** (staging), deployed from `main` by `release.sh`. Deploy, contact form, CSP: `docs/deploy.md`. The server and Plesk belong to `../web-prod`; header/CSP changes go through it (`../web-prod/docs/headers.md`).

- **GitHub:** https://github.com/wbonis/homepage
- **LinkedIn:** https://www.linkedin.com/in/wbonis/

## Contact

- **Private:** bonis@bonis.de
- **Business:** wb@stylite.de

## Commands

```bash
pnpm dev        # Start Vite dev server (proxies /api to :8788)
pnpm dev:api    # Contact server (server/) in dev mode on :8788
pnpm build      # Production build (Terser + Lightning CSS)
pnpm serve      # Preview production build
pnpm typecheck  # svelte-check + server tsc
pnpm check      # Gate (pre-push): typecheck, server + tool tests, build, CSP check
./release.sh staging|live   # Deploy to Plesk via deploy-* branches (docs/deploy.md)
```

Server tests: `node --test` (`server/test/`, `tests/`); TDD for server and tools. Formatting uses Prettier (tabs, single quotes, 100-char width). Node 26 (`.nvmrc`); server deps via npm in `server/`, app deps via pnpm.

## Architecture

**Entry flow:** `index.html` → `src/main.ts` → `Desktop.svelte` → TopBar, WindowsArea, Dock, Wallpaper, BootupScreen

### State (`src/state/`)

All state uses Svelte 5 `$state` runes. Key files:

- `apps.svelte.ts` — open/close, z-index layering, fullscreen, drag state for all app windows
- `preferences.svelte.ts` — theme (light/dark), accent color, wallpaper; persisted to localStorage via `persisted.svelte.ts`
- `dock.svelte.ts` — dock visibility
- `menubar.svelte.ts` — menu configs and notch visibility

### Apps (`src/components/apps/`)

Each app (Finder, Terminal, Calendar, etc.) is a self-contained Svelte component rendered inside a `Window`. App metadata (title, default size, resizability) is defined in `src/configs/apps/apps-config.ts`. `AppNexus.svelte` acts as the app router.

### Configs (`src/configs/`)

- `apps/apps-config.ts` — app definitions
- `menu/` — menu bar and context menu structures
- `theme/colors.config.ts` — accent color HSL values
- `wallpapers/wallpaper.config.ts` — wallpaper definitions

### Actions (`src/actions/`)

Reusable Svelte actions: `click-outside`, `focus-outside`, `elevation`, `trap-focus`, `portal`.

### Helpers (`src/helpers/`)

Small utilities: `create-app-config`, `create-menu-config`, `fade`, `sleep`, `random`.

## Custom Vite Plugins

- **`prefetch-plugin.ts`** — Injects `<link rel="prefetch">` tags for all build chunks (excluding `.webp`) into `index.html` at build time
- **`blog-seo-plugin.ts`** — Fetches blog posts from `https://blog.stylite.de/blog/index.xml` (RSS) at build time, injects them as `<noscript>` HTML for SEO, generates `sitemap.xml` (only `bonis.de` URLs), and adds JSON-LD structured data

## Christmas village (`/xmas/`)

Separate page without Svelte: `xmas/index.html` + `src/xmas/` (WebGL2 snow globe), shared lights through `server/src/xmas-*.ts`. Details: `docs/deploy.md`. Tests: `tests/xmas.test.ts`, `server/test/xmas.test.ts`.

## New Year's page (`/silvester/`)

Separate page without Svelte and without a server part: `silvester/index.html` + `src/silvester/` (WebGL2). The same city is drawn in ten eras while scrolling; `timeline.ts` maps scroll position to eras (`style` picks the look in the shaders), `arrange.ts` arranges one melody per era; the finale and the Flight play recordings (`recordings.ts`, sources in `musik/README.md`). After the finale comes the Flight (`fly/`): a coast city with its own renderer, on autopilot or steered by the visitor; `silvester-flight.ts` is loaded late and must keep that name (prefetch and precache rules go by it). Terms: `GLOSSARY.md`. Code shared with the village: `src/greetings/`. Tests: `tests/silvester.test.ts`, `tests/silvester-flight.test.ts`.

## Marble run (`/silvester2026/`)

Separate page without Svelte and without a server part: `silvester2026/index.html` + `src/silvester2026/` (Babylon.js, Havok physics as WebAssembly). One tap on the bottle starts a real chain reaction: marble, photo dominoes, chimes, cannon, funnel, looping, burning hoop, champagne bottles, fuse with countdown, mirror ball, the old year falls, the new one lights up. Afterwards the visitor flies freely and throws balls.

- `machine/`: layout (`course.ts`, from the cannon on `ride.ts`), thrown balls (`play.ts`), bodies and order of events (`machine.ts`), the marble's tune (`notes.ts`, positions measured from the simulation: moving the chimes means measuring again). Runs without a picture in `tests/silvester2026.test.ts`; run it after every change of the layout.
- `stage/`: materials, reflections, backdrop, props, lens. `show/`: camera (`ride-shots.ts` for the wild part), what happens at each step (`acts.ts`), free flight (`roam.ts`), sparks, finale, lanterns, sound. Photos and recordings come from `src/silvester/` (`fotos/`, `musik/README.md`): changing them changes both pages.
- WebAssembly needs `'wasm-unsafe-eval'` in the CSP of the Plesk plan; `pnpm test:csp` fails without it.
- Chunks of the engine are named `silvester2026-*` (`vite.config.ts`), so the desktop app neither prefetches nor precaches them.

The photos in `src/silvester/fotos/` show Wim, family and friends. Wim decided on 2026-12-24 to have these in this public repository; ask before adding more. They are WebP, at most 720 px, without metadata. Without a file its frame is left out (`src/silvester/photos.ts`).

A new page of this kind needs: an input in `vite.config.ts`, its name in the workbox `globIgnores` and in `prefetch-plugin.ts`, and a redirect in `server/src/http.ts` (`PAGES`).

## SEO / `index.html`

The `<noscript>` block in `index.html` is the canonical SEO fallback for crawlers. Its content **must match real data from the apps** — never use placeholder or fake content. Source of truth for each section:

- **Experience** → `src/components/apps/Notes/` (resume/CV data)
- **Skills** → `src/components/apps/AboutMe/` (skills & expertise)
- **Achievements & Education** → `src/components/apps/Notes/` (resume data)
- **Links/Contact** → `src/components/apps/Contact/` and CLAUDE.md contact info

When app content changes (e.g. new job, new skill), update the `<noscript>` block in `index.html` to match. The `blog-seo-plugin.ts` automatically appends blog posts into the noscript block after the static sections at build time.

**Sitemap** (`sitemap.xml`) is generated by `blog-seo-plugin.ts` at build time — contains only `https://www.bonis.de/` with a `<lastmod>` of the build date. No cross-domain URLs.

## Images

Wallpapers and assets are optimized via `vite-imagetools`. Import images with query params (e.g. `?w=800&format=webp`) to get optimized variants at build time.

## Security — Contact Form

`/api/contact` and `/api/altcha` are served by the Node server in `server/` (Plesk/Passenger), ported from truenas-deutschland: self-hosted **ALTCHA** proof of work, honeypot, rate limits, same-origin check, nodemailer with STARTTLS required, input limits (name 2–100, email 254, subject 200, message 5000), generic errors to the client. Details and env var names: `docs/deploy.md`, `.env.example` (names only, the repo is public: never commit values).

Two forms use it, both through `src/helpers/contact.ts`:

1. **Mail app** (`src/components/apps/Mail/Mail.svelte`)
2. **Bug report dialog** (`src/components/Desktop/ScreenOverlay.svelte`)

**CSP:** no inline scripts, no `<style>` elements; `style=""` attributes are allowed. `pnpm test:csp` checks the build against `deploy/nginx-directives.conf`.

## Key Conventions

- **Path alias:** `🍎/*` resolves to `./src/*` (configured in tsconfig and Vite)
- **Svelte 5 runes:** Use `$state`, `$derived`, `$effect` — not legacy stores
- **CSS:** Global custom properties in `src/css/global.css`; component styles are scoped with `s-{hash}` prefix
- **Light/dark mode:** Toggled via `light`/`dark` class on `<body>`
- **Icons:** Via `unplugin-icons` with multiple `@iconify-json/*` icon sets
- **Animations:** Custom spring physics in `state/spring.svelte.ts`; dragging via `@neodrag/svelte`
- **PWA:** Configured via `vite-plugin-pwa` with workbox service worker
- **Node version:** 26 (see `.nvmrc`, `.node-version`)
- **Package manager:** pnpm 10.12.3
- **Browser targets:** `defaults, not IE 11, not IE_Mob 11, not dead` (via browserslist + Lightning CSS)
