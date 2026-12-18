---
version: 1
slug: "n-creategoodreceipt-creategoodreceipt-jsx-4ad3c221"
primary_target: "src/features/GoodReceipt/presentation/CreateGoodReceipt/CreateGoodReceipt.jsx"
related_targets: ["src/common/components/layout/MainLayout.jsx"]
---

# Surface brief: app shell + create goods receipt

Scope: MainLayout, Sidebar, tab bar, CreateGoodReceipt. Mode: Operate.
Audience and job: Staff on desktop or tablet types a few lines into a receipt slip.
Constraints: keep navy+teal, logo, routes, tabs, roles, vi/en, dark mode; avoid sparse layouts that force scrolling.
Chosen by user: decision card "Phiếu kho" (.impeccable/mocks/decision/pick.html).

## Direction contract

THESIS: The screen is the warehouse receipt slip itself, filled in place. It refuses the stack of floating white cards.

OWN-WORLD: One white sheet with ruled cells and 2px navy section rules on a cool grey-teal ground, dark teal sidebar, teal only for actions and selection, Be Vietnam Pro with tabular figures.

STORY: Staff fills the header cells, types the lines, reads the running total, creates the slip.

FIRST VIEWPORT: Compact sidebar; underline tabs; sheet with title and Excel actions, a ruled header-cell grid, line table, and a sticky total bar with the create button at right.

FORM: Warehouse receipt slip; user picked the IMPECCABLE'S PICK card (grounded candidate 1); seed:cd4e61709bff1802.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
