# LEFATSHE.WORLD

**LEFATSHE.WORLD** (*"the Earth / the world"* in Sesotho & Setswana) is an Africa-first interactive 2D & 3D public data atlas covering every country worldwide.

It combines public statistical series, live environmental hazard telemetry, and sourced news/encyclopedia feeds into a single spatial interface—with the observation year and originating institution shown beside every figure.

## Features

- **Africa-First, Global Reach:** Opens focused on sovereign Africa with instant switching across all 6 continents, subregions, and global view.
- **Synchronized 2D & 3D Cartography:** Smooth Natural Earth 2D vector/satellite projection and hardware-accelerated Three.js 3D globe (`Dark`, `Light`, and `NASA Blue Marble Satellite` appearances) with multi-touch pinch-to-zoom, cursor-anchored zoom, inertia, and saved camera viewpoints.
- **Public Multi-Agency Indicators:** World Bank WDI, ILOSTAT labor series, WHO Global Health Observatory, IMF World Economic Outlook, UNSD SDG indicators, Open-Meteo capital weather, and Oxford Insights AI readiness benchmarks.
- **Live Flows & Hazard Telemetry:** Interactive shipping lanes, aviation corridors, rail freight, subsea fiber cables, NASA EONET, GDACS, and USGS hazard feeds, plus a draggable regional YouTube news mini-player.
- **Deep-Linkable & Shareable Views:** Every country, drawer tab, choropleth metric, projection, compare set, and camera pose can be shared via URL with dynamic `/api/og` social preview cards.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000` for the landing page or `http://localhost:3000/atlas` for the interactive atlas.

### Environment Variables (Optional)

Copy `.env.example` to `.env` if you want optional Gemini search-grounded ocean-turmoil enrichment:

```bash
GEMINI_API_KEY=your_api_key_here
```

All core World Bank, WHO, IMF, UNSD, Wikipedia, Open-Meteo, NASA EONET, GDACS, USGS, and RSS features run without an API key.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Express + Vite dev server on port `3000` |
| `npm run build` | Build production SPA bundle into `dist/` |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm test` | Run unit & server policy tests (`tsx --test`) |
| `npm run e2e` | Run Playwright end-to-end tests |

## Deployment (Vercel)

- Static frontend builds to `dist/` via Vite (`vercel.json`).
- All `/api/*` endpoints are served by the single Fluid Compute entry at `api/[...slug].ts` with edge `Cache-Control` (`s-maxage` + `stale-while-revalidate`) headers and rate limiting.
