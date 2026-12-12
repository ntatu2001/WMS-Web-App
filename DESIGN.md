---
name: Trường Nguyên WMS
description: The warehouse receipt slip, filled in place. Navy ink, ruled white paper, teal for action.
colors:
  navy-ink: "#0a1830"
  slip-ground: "#e9eff1"
  slip-paper: "#ffffff"
  inset-paper: "#f2f6f7"
  ruled-line: "#c3d0d4"
  muted-ink: "#4f6168"
  action-teal: "#1a6f7a"
  action-teal-deep: "#135560"
  bright-teal: "#2dd4bf"
  rail-teal: "#0c2f3a"
  rail-text: "#ffffff"
  error-red: "#f03b28"
  success-green: "#149117"
typography:
  headline:
    fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.25
  total:
    fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "23px"
    fontWeight: 700
    fontFeature: "'tnum'"
  value:
    fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "16px"
    fontWeight: 500
  body:
    fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
    fontFeature: "'tnum'"
  nav:
    fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.3
  label:
    fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "13px"
    fontWeight: 600
rounded:
  sheet: "0px"
  control: "6px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.action-teal}"
    textColor: "{colors.rail-text}"
    typography: "{typography.value}"
    rounded: "{rounded.control}"
    padding: "0 36px"
    height: "52px"
  button-primary-hover:
    backgroundColor: "{colors.action-teal-deep}"
  button-secondary:
    backgroundColor: "{colors.slip-paper}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  tab:
    textColor: "{colors.muted-ink}"
    typography: "{typography.nav}"
    padding: "0 16px"
    height: "44px"
  tab-active:
    textColor: "{colors.navy-ink}"
  nav-item:
    textColor: "{colors.rail-text}"
    typography: "{typography.nav}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "44px"
  nav-item-active:
    backgroundColor: "{colors.action-teal}"
    textColor: "{colors.rail-text}"
  input:
    backgroundColor: "{colors.slip-paper}"
    textColor: "{colors.navy-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 8px"
    height: "44px"
  header-cell:
    backgroundColor: "{colors.slip-paper}"
    textColor: "{colors.navy-ink}"
    typography: "{typography.value}"
    rounded: "{rounded.sheet}"
    padding: "10px 12px 6px"
---

# Design System: Trường Nguyên WMS

## Overview

**Creative North Star: "The Receipt Slip" (Phiếu kho)**

The screen is the warehouse receipt slip itself, filled in place. One white sheet sits on a cool grey-teal ground. Its header is a grid of ruled cells, its lines are a ruled table, and its sections are separated by heavy navy rules, the way a printed form is. A dark teal rail holds navigation. It rejects the stack of floating white cards.

This is an operating tool for staff typing a few lines on a desktop or tablet. Density is moderate and even: controls are comfortable to hit, but the whole slip and its running total stay in view without needless scrolling.

**Scope and status.** This world is applied so far only to the app shell (sidebar, tab bar, main layout), the Create Goods Receipt screen and the Overview (dashboard) screen, and it is pending the user's approval. Other screens still use the old look. They share the color tokens and font, so they have partly shifted, but they have not been redesigned. The user has confirmed keeping the Trường Nguyên logo and the navy and teal identity.

**Key Characteristics:**
- One sheet per task, ruled into cells and rows.
- Two rule weights: strong rules between sections, hairlines between cells and rows.
- Teal marks action and selection only.
- Flat surfaces; shadow is reserved for things that float above the page.
- Be Vietnam Pro with tabular figures throughout.
- Light and dark themes, Vietnamese and English.

## Colors

Navy ink on white paper over a cool grey-teal desk, with one teal for doing and selecting.

### Primary
- **Action Teal** (action-teal): The filled create button, active sidebar item, active tab underline, selected dropdown option, focus outline, secondary-button hover border. Deepens to Action Teal Deep on hover.
- **Bright Teal** (bright-teal): Source of the translucent washes (12% light, 16% dark) behind hovered buttons, hovered tabs and the focused header cell. Not used as a text color on light surfaces.

### Neutral
- **Navy Ink** (navy-ink): Text, and the strong section rule in light theme.
- **Slip Ground** (slip-ground): The page behind the sheet.
- **Slip Paper** (slip-paper): The sheet, header cells, inputs, summary bar.
- **Inset Paper** (inset-paper): Import banners and the delete button's hover.
- **Ruled Line** (ruled-line): 1px cell and row dividers, control borders, sheet edge, tab-bar baseline.
- **Muted Ink** (muted-ink): Field labels, table headers, derived or empty values, inactive tabs.
- **Rail Teal** (rail-teal): Sidebar, mobile top bar, collapsed-item tooltip. Its text is Rail Text, at 85% opacity when inactive.

### Status
- **Error Red** (error-red): Required asterisk, field and row errors, error banner, delete hover.
- **Success Green** (success-green): Import success banner.

The older status set (info, warning, critical, pending, connection dots) remains in `tokens.css` for screens outside this redesign.

### Dark theme

Same roles, remapped in `common/styles/tokens.css` under `data-theme`: ground `#0d1719`, paper `#142225`, inset `#1b2d31`, ruled line `#2c4248`, strong rule `#587a83`, ink `#e6e9ee`, muted ink `#93a8ae`, action fill `#1d7884` (hover `#238b99`), rail `#0b232b`. Active sidebar item stays Action Teal.

### Named Rules

**The Teal Means Action Rule.** Teal appears only where something can be done or is currently selected. It never decorates headings, borders of static content, or figures.

**The Token Only Rule.** Colors come from the CSS variables in `tokens.css`, so that both themes follow. No hardcoded surface or text colors in screen styles.

## Typography

**Display, Body and Label Font:** Be Vietnam Pro (with system-ui, -apple-system, Segoe UI, sans-serif), self-hosted in weights 400, 500, 600 and 700.

**Character:** One family with full Vietnamese diacritics. Hierarchy comes from weight and a narrow size range, not from a second face. Tabular figures are set on the body so quantities and totals align.

### Hierarchy
- **Headline** (700, 24px, 1.25): The slip title, once per sheet.
- **Total** (700, 23px): Line count and total quantity in the summary bar. Line quantity inputs use the same weight at 17px, right-aligned.
- **Value** (500, 16px): Header-cell values and the primary button (600).
- **Nav** (500, 15px, 1.3): Sidebar items and tabs; 600 when active.
- **Body** (400, 14px, 1.6): Table cells, inputs, banners, secondary buttons (600).
- **Label** (13px): Field labels (400) and table column headers (600), in muted ink, sentence case. Row errors are 12.5px.

### Named Rules

**The Figures Line Up Rule.** Quantities are right-aligned with tabular figures, and totals are the largest numbers on the sheet.

## Layout

A fixed sidebar rail (224px; 72px collapsed, icon only) beside a scrolling main column with 24px padding (16px below 768px). Below 768px the rail becomes a 260px off-canvas drawer under a 52px top bar.

The sheet fills the main column: title row with file actions at right, header-cell grid, line table, add-row button, then a sticky summary bar holding totals at left and the create button at right.

The header grid is six columns with 1px gaps; ordinary cells span two and long values (supplier, employee) span three. From 640px to 900px cells go two per row and the date takes a full row. From 901px to 1100px the date column widens. Below 640px it is one column.

The table is fixed-layout with a 620px minimum and scrolls sideways inside its own wrapper. At 1100px and below the product code column is hidden and the code moves under the product name.

Spacing follows 4, 8, 12, 16, 24 and 40px. The 24px inset aligns the title, table first column, add button and summary.

### Named Rules

**The Total Stays Visible Rule.** The running total and the primary action stick to the bottom of the viewport.

**The Narrow Screen Folds Rule.** Narrow widths move secondary data under its parent field; they do not drop it or truncate the name.

## Elevation & Depth

The page is flat. Depth comes from paper on ground, a 1px sheet edge, and rules. The sheet, cells, buttons, tabs and summary bar carry no shadow. Shadow belongs only to things that float over the page: the mobile drawer, collapsed-rail tooltip, settings flyout and dropdown menus.

### Shadow Vocabulary
- **Drawer** (`0 0 24px rgba(0, 0, 0, 0.35)`): Off-canvas sidebar on mobile.
- **Tooltip** (`0 8px 20px rgba(0, 0, 0, 0.35)`): Collapsed sidebar item names.
- **Flyout** (`0 20px 45px rgba(0, 0, 0, 0.45)`): Settings submenu.

### Named Rules

**The Flat Sheet Rule.** If it is part of the document, it is ruled, not lifted.

## Shapes

The sheet and its cells are square. Controls a hand touches (buttons, inputs, selects, sidebar items, banners) share one gentle 6px corner. Settings flyout and tooltip keep larger corners from the earlier look.

### Named Rules

**The Two Weights Rule.** A 2px strong rule (navy in light, `#587a83` in dark) closes each section of the slip: title, header grid, and the top of the summary bar. Everything within a section is divided by 1px hairlines.

## Components

### Buttons
Plain and rectangular, with one filled action per sheet.
- **Primary:** Action Teal fill, white 16px 600 text, 52px tall, 36px side padding, pushed to the right of the summary bar. Hover deepens the fill.
- **Secondary:** Paper fill, 1px ruled-line border, 14px 600 text, 44px tall, 16px side padding, 16px leading icon with 8px gap. Hover adds the teal wash and a teal border. Disabled at 55% opacity.
- **Row delete:** 44px square, borderless, muted icon; hover and focus turn it Error Red on inset paper. Disabled at 35% when only one row remains.

### Inputs and Fields
- **Header cell:** The cell is the field. Muted 13px label with a red asterisk, borderless 44px control beneath, 76px minimum height. Focus washes the whole cell and draws a 2px Action Teal outline inside it. Error text sits inside the cell under the control.
- **Line input:** 44px, 1px ruled-line border, 6px corner. Focus turns the border Action Teal with a soft teal ring. Quantity is right-aligned, 17px 700.
- **Select:** react-select with a 44px control and no indicator separator; the menu is portaled, selected option filled Action Teal, focused option washed teal.
- **Derived values** (product code, unit): plain text, never an input; an en or em dash in muted ink when empty.

### Navigation
- **Sidebar item:** 44px, 6px corner, 19px outline icon and 15px label with 12px gap. Active is filled Action Teal at 600; hover is a 10% white wash. Collapsed shows the icon with a tooltip.
- **Tabs:** Underline style on a 1px baseline. 44px tall; active has a 3px Action Teal underline and 600 navy text; inactive is muted with a teal wash on hover. The bar scrolls sideways when crowded.

### Banners
Inset paper, 1px border in the status color, 6px corner, 14px text; errors list one problem per line.

### The Slip (signature component)
A single bordered paper rectangle holding, in order: title row, header-cell grid, line table, add-row button, sticky summary bar. Each major boundary is a strong rule.

## Do's and Don'ts

### Do:
- **Do** put a document-entry task on one sheet, divided by rules.
- **Do** use the 2px strong rule between sections and 1px hairlines within them.
- **Do** keep controls at 44px and the primary action at 52px for tablet use.
- **Do** keep Action Teal for actions, selection and focus.
- **Do** check both themes and both languages; labels run longer in one than the other.
- **Do** keep the Trường Nguyên logo and the navy and teal identity.

### Don't:
- **Don't** split one document into a stack of floating white cards.
- **Don't** add shadows to the sheet or anything inside it.
- **Don't** box a header-cell control; the cell border already frames it.
- **Don't** change routes, tabs, role gating or the business flow as part of restyling.
- **Don't** spread layouts so thin that a few lines of data force scrolling.
