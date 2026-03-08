# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

`fetch-controlled-image` is a single-file React component library that replaces native `<img>` loading with `fetch` + `AbortController`. This gives control over request lifecycle, avoids browser per-domain concurrent request limits, and enables graceful fallback with CORS error detection.

The entire component lives in `index.tsx` at the repo root. There is no `src/` directory.

## Commands

```bash
pnpm install          # install dependencies
pnpm test             # run tests (jest + jsdom)
pnpm test -- --watch  # watch mode
pnpm test -- --coverage  # coverage (80% threshold on branches/functions/lines/statements)
pnpm run build        # TypeScript compile to dist/
pnpm run lint         # eslint on index.tsx
```

### Playground (Vite + React demo app)

```bash
cd playground && pnpm install && pnpm run dev
```

## Architecture

- **`index.tsx`** — Single exported component `FetchControlledImage`. Uses a `useEffect` keyed on `[src, fallback]` that fetches the image as a Blob, creates an object URL, and sets it as the `<img>` src. Cleanup aborts in-flight requests and revokes object URLs.
- **`tests/FetchControlledImage.test.tsx`** — Jest + React Testing Library tests. Global mocks for `fetch`, `URL.createObjectURL`, and `URL.revokeObjectURL`. Tests cover success, fallback on error, abort on unmount/src-change, and race conditions.
- **`playground/`** — Separate Vite app for visual testing. Has its own `package.json` and `node_modules`.

## Key Design Decisions

- Fetch uses `credentials: "omit"` to avoid CORS issues with CDN redirects (`Access-Control-Allow-Origin: *` is incompatible with `credentials: 'include'`).
- On fetch failure, the component falls back to setting the raw `src` on the `<img>` tag, leveraging the browser's native image loading as a last resort.
- A `loadedSrcRef` prevents duplicate `onLoad` callbacks in React StrictMode.
- CORS errors are detected post-fallback via a `no-cors` HEAD request probe, so error diagnosis never blocks the user from seeing the image.
