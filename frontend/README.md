# FFIL frontend

Public website and admin console for Foster Feed Industries Ltd.
Vite + React + TypeScript, plain CSS, React Router.

```bash
npm install
npm run dev       # http://localhost:5173  (admin: /admin)
npm run build     # type-check + production build into dist/
npm test          # browser tests (builds first; uses the Chrome installed on this computer)
```

## Structure

| Path | What it holds |
|---|---|
| `src/api/` | Data shapes (`types.ts`), requests (`index.ts`, `http.ts`), loaded data (`store.ts`), cart |
| `src/pages/` | `SitePage` (any admin-managed page), product, category, article, order, 404 |
| `src/components/sections.tsx` | How each page section looks; its editable fields are in `src/api/sections.ts` |
| `tests/` | Browser tests |
| `src/admin/` | Admin console (loaded only when `/admin` is opened) |
| `src/components/` | Header, footer, heroes, cards, forms, modal |
| `src/styles/` | `base.css` (tokens, buttons, fields), `site.css`, `admin.css` |

## Pages and content

Every page is a list of sections edited in Admin → Pages. To add a section type: add it to `SectionType`
in `types.ts`, its fields in `sections.ts`, and its look in `components/sections.tsx`.
Wording outside sections (header, footer, product notes, districts, form lists) is in Settings → Site content.
Form labels, button states and checkout wording are part of the interface and stay in code.

## Backend

The server is in `../backend` (see its README). It must be running: start it with `npm run dev` there, then
`npm run dev` here. In production the backend serves the built website, with live page titles, share previews,
`sitemap.xml` and `robots.txt`.

`src/api/index.ts` holds every request; `src/api/store.ts` holds the data the screens draw.
`npm test` starts the real backend with an in-memory database (`tests/server.ts`).
