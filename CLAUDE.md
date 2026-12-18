# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Warehouse Management System frontend: React 18 + Vite, plain JavaScript (no TypeScript). The backend (WarehouseAPI) and the scheduling service are separate and not in this repo. Code comments and UI source language are Vietnamese.

## Commands

```bash
npm run dev            # Vite dev server
npm run build          # production build to dist/
npm run lint           # ESLint (warnings from react-hooks/exhaustive-deps already exist; errors fail CI)
npm test               # Vitest, single run
npm run test:watch
npm run test:coverage
npx vitest run src/features/Login/LoginScreen.test.jsx   # one file
npx vitest run -t "part of test name"                    # by name
npm run test:e2e                                         # Playwright (builds and previews on :4173 itself)
npx playwright test e2e/auth.spec.js -g "name"           # one spec / test
```

- **Windows:** run Vitest from a path with an uppercase drive letter (`D:\...`). From `d:\...` every suite fails with "Vitest failed to find the runner".
- Playwright reuses an already running server on port 4173 outside CI, so stop any stale preview after changing code.
- CI (Node 22) runs lint, coverage, build, then E2E.
- Copy `.env.example` to `.env` to set `VITE_API_BASE_URL`. It must end with `/`, because URLs are concatenated onto it.

## Architecture

### Layout
`src/features/<Feature>/presentation/<Screen>/` holds screens and their `.module.scss`; `features/<Feature>/utils/` holds Excel/PDF logic. Shared code is in `src/common/`, API modules in `src/api/`, Redux in `src/store/slices/`. Tests sit next to their source. `src/structure.txt` is an outdated plan; don't rely on it.

A top-level screen (e.g. `GoodReceipt.jsx`) is a tab container: it keeps the active tab in `?tab=`, hides tabs by role, and renders sibling screen folders.

### Routing and authorization
- Routes are in `src/App.jsx`. Sidebar entries and the default route per role come from `src/common/config/menuConfig.js`. Role restrictions are declared in **both** places (`RequireRole roles={[...]}` and the menu item's `roles`), and some screens also gate tabs or sections internally. See `UserGuide/Role_Authorization_Requirements.md`.
- `/setting/*` renders the last visited screen behind an overlay panel through a hand-written ternary chain in `App.jsx`; a new top-level page must be added there too.
- The router is `HashRouter` in production and `BrowserRouter` in dev. `VITE_ROUTER_MODE` overrides it (E2E uses `browser`, which also switches Vite `base` from `./` to `/`).

### Auth and HTTP
- `src/api/axiosClient.js` adds the bearer token, **unwraps `response.data`** (API modules resolve to the body), and on 401 refreshes once while queueing concurrent requests.
- The access token lives only in Redux; the refresh token is in `localStorage`. `LoginGuard` refreshes silently after a reload. Roles and `employeeId` are decoded from the JWT (`src/api/authApi.js`).
- The backend returns HTTP 400 for every error with `{ code, message, detail }`. Use `getApiErrorMessage` from `src/api/apiError.js`. Success responses have no envelope.
- `src/api/axiosAlgorithm.js` is a second client for the scheduling service (`schedulingApi.js`) with no auth. Its base URL is `VITE_SCHEDULING_BASE_URL`, defaulting to the deployed `https://wms-slap-algorithm.onrender.com/api/`.
- Endpoint contracts are documented in `UserGuide/API_Guide_For_Frontend.md`. Its "no authentication" section is out of date; `Authentication_Authorization_Guide.md` covers auth.

### Realtime overview
`Dashboard.jsx` uses `useOverviewRealtime` (SignalR hub `hubs/overview`, event `overviewChanged`, which is only a signal to refetch over REST) with `usePolling` as the fallback while disconnected. See `UserGuide/Realtime_Overview_SignalR_Guide.md`.

### AI assistant UI actions
The AI service can send `ui_action` SSE events (`{ id, type, version, params, requiresConfirmation }`). `src/features/Assistant/actions/registry.js` is the allowlist: only the types listed there run, params are re-validated, and roles are checked again. Navigation, filters and form prefill run on arrival (filters travel in the URL, e.g. `?tab=manage&warehouse=&period=&lot=`; prefill goes through the `aiDraft` slice and the create forms apply it once). Types that change data (`update_lot_status`) never run on arrival: `runUiAction` returns `pending`, `ActionCard` asks the user, and only Confirm calls the backend with the user's own session. The outcome is then reported to `POST /api/v1/actions/{id}/outcome`. A new action type needs a registry entry, i18n keys in `vi.js` and `en.js`, a tool label in `MessageList.jsx`, and a change in the AI service's `app/rag/ui_tools.py`.

### i18n
Custom, no library: `useTranslation()` returns `t('dotted.key', { vars })`; add every key to both `common/i18n/vi.js` and `en.js` (Vietnamese is the fallback). Some data values sent to the API are canonical Vietnamese strings; translate only their labels through `common/i18n/labels.js`, never the value. Exported PDF accounting documents stay in Vietnamese regardless of UI language.

### Theming and styling
Colors are CSS variables in `common/styles/tokens.css`, selected by `data-theme` on `<html>` (set by `useApplyTheme` and an anti-flash script in `index.html`). `common/styles/_variables.scss` aliases them for SCSS modules. Don't hardcode colors; charts use `common/utils/chartTheme.js`. Styling is mainly SCSS modules, with some Tailwind and styled-components.

### Excel and PDF
- `xlsx-js-style`, `jspdf` and the base64 Roboto fonts (needed for Vietnamese glyphs) are loaded with dynamic `import()`; keep them out of the main bundle.
- Import templates exist twice, in `ExcelTemplate/` and `public/`. Keep both copies identical, and in step with `parseReceiptExcel.js` / `parseIssueExcel.js`.
- `common/pdf/fonts/*.js` are generated by `scripts/generate-pdf-fonts.mjs`; don't edit them.

### Static data
`src/app/mockData/` is not only test data: production screens import lookup tables from it (units, storage levels, lot statuses, stock-take reasons and types).

## Testing
- Unit tests: use `renderWithProviders` / `createTestStore` from `src/test/test-utils.jsx`. A new Redux slice must be registered there as well as in `store/store.js`.
- E2E: no real backend. Mock requests with `e2e/fixtures/mockApi.js` and sign in with `loginAs` from `e2e/fixtures/auth.js`.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
