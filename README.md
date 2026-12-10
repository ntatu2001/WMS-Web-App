# WMS-Web-App

Web frontend for a Warehouse Management System (WMS), built with React 18 and Vite.

This repository contains the frontend only. The backend (WarehouseAPI) and the location-scheduling service are deployed separately.

## Features

Menu names are shown in English, with the Vietnamese label in parentheses. The interface supports both languages.

| Module | Description | Access |
| --- | --- | --- |
| Overview (Tổng quan) | Warehouse statistics charts, updated in real time | Admin |
| Storage (Lưu trữ) | View storage locations and their status | Manager, Admin |
| Goods Receipt (Nhập kho) | Create receipts (manually or from Excel), track incomplete receipts, manage receipts | All signed-in users (some tabs are Manager/Admin only) |
| Goods Issue (Xuất kho) | Create issues (manually or from Excel), track incomplete issues, manage issues | All signed-in users (some tabs are Manager/Admin only) |
| Stock Take (Kiểm kê) | Count and adjust material lots | All signed-in users |
| History (Lịch sử) | Receipt, issue and stock-take history | Manager, Admin |
| Catalogue (Danh mục) | Goods, employees, warehouses, storage locations | Manager, Admin |
| Settings (Cài đặt) | Account, light/dark theme, language (Vietnamese/English), user creation (Admin) | Varies by item |

Data can also be exported to Excel and PDF. PDF accounting documents are always produced in Vietnamese.

## Tech stack

- React 18, React Router, Redux Toolkit
- Vite, SCSS Modules, Tailwind CSS
- Axios (JWT access/refresh tokens), SignalR
- ApexCharts, xlsx-js-style, jsPDF
- Vitest, Testing Library, Playwright

## Getting started

### Prerequisites

- Node.js 22 or later
- A running WarehouseAPI instance (default `http://localhost:5037`)
- The scheduling service, if you use location allocation (defaults to `https://wms-slap-algorithm.onrender.com`)

### Installation

```bash
git clone https://github.com/ntatu2001/WMS-Web-App.git
cd WMS-Web-App
npm ci
```

Create a `.env` file from the example:

```bash
cp .env.example .env
```

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | WarehouseAPI base URL, **must end with `/`**. Example: `http://localhost:5037/WarehouseAPI/` |

`VITE_SCHEDULING_BASE_URL` is optional and overrides the scheduling service base URL (default `https://wms-slap-algorithm.onrender.com/api/`, **must end with `/`**).

### Run the app

```bash
npm run dev
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Lint the code with ESLint |
| `npm test` | Run unit tests |
| `npm run test:watch` | Run unit tests in watch mode |
| `npm run test:coverage` | Run unit tests with a coverage report |
| `npm run test:e2e` | Run end-to-end tests |
| `npm run test:e2e:ui` | Run end-to-end tests in the Playwright UI |

## Testing

- **Unit tests** sit next to the source files (`*.test.js`, `*.test.jsx`).
- **End-to-end tests** are in `e2e/`. The API is mocked, so no backend is needed. Install the browser before the first run:

  ```bash
  npx playwright install chromium
  ```

- On Windows, run tests from a path with an uppercase drive letter (`D:\...`). From `d:\...`, Vitest fails with `failed to find the runner`.

CI (GitHub Actions) runs lint, unit tests, the build and end-to-end tests on every pull request and every push to `main`.

## Deployment

`npm run build` produces a `dist/` folder that can be served as static files. The production build uses `HashRouter`, so no server-side rewrite rules are required.

`VITE_API_BASE_URL` is embedded at build time, so set it correctly before building.

## Project structure

```
src/
├── api/        # API modules
├── app/        # Static data (lookup tables, mock data)
├── common/     # Shared components, hooks, i18n, theme, utilities
├── features/   # Screens, grouped by business area
├── realtime/   # SignalR connection
├── store/      # Redux store and slices
└── test/       # Test utilities
e2e/            # Playwright tests
ExcelTemplate/  # Excel import templates (copies live in public/)
UserGuide/      # API, authentication and authorization documents
```

## Documentation

The guides in `UserGuide/` are written in Vietnamese.

- [Frontend API guide](UserGuide/API_Guide_For_Frontend.md) (its authentication section is out of date; see the next document)
- [Authentication and authorization](UserGuide/Authentication_Authorization_Guide.md)
- [Role-based authorization requirements](UserGuide/Role_Authorization_Requirements.md)
- [CLAUDE.md](CLAUDE.md): architecture notes for Claude Code, also useful for developers
