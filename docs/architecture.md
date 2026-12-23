# Current architecture (web app / PWA)

Snapshot of how the app works *today*, before any refactoring. Plain HTML/CSS/JS, no build step, about 750 lines total.

## Files

| File | Role |
|---|---|
| `index.html` | Page layout: header (date + "x/y done"), habit list, `+` button, add/edit bottom sheet, toast with Undo |
| `app.js` | All logic and UI code (~390 lines) |
| `styles.css` | Styling, light/dark mode via CSS variables, animations, notch-safe spacing |
| `sw.js` | Service worker: caches all files, serves cache first and refreshes in the background ("stale-while-revalidate") |
| `manifest.json` + `icons/` | PWA install metadata and icons |
| `vendor/Sortable.min.js` | Copied SortableJS library for drag-to-reorder |
| `tests/test_reorder.py` | 7 Playwright e2e tests (Python) for reordering |

## Data model

Everything lives in one object, saved to `localStorage` under the key `habit-tap-v1`:

```js
{
  habits: [ { id, name, emoji, goal, color }, … ],   // order = display order
  log: { "2026-12-20": { [habitId]: count }, … }      // one entry per local day
}
```

New users get three sample habits (Drink water, Pushup sets, Read).

## What happens when you tap

```mermaid
sequenceDiagram
  participant U as User
  participant C as Card (DOM)
  participant A as app.js
  participant S as localStorage
  U->>C: tap
  C->>A: bump(+1)
  A->>A: setCount() updates state.log[today]
  A->>S: save() writes the whole state
  A->>C: updateCard() redraws ring, count, streak, dots
  A-->>U: haptic, and on reaching the goal: celebrate + toast
```

## app.js sections

| Section | Functions | Logic or UI? |
|---|---|---|
| Constants | `EMOJIS`, `COLORS`, `LONG_PRESS_MS`, … | Mostly logic (shareable) |
| Dates | `dayKey`, `addDays` | Logic |
| State | `load`, `save`, `getCount`, `setCount`, `streak` | Logic, but tied to the global `state` and `localStorage` |
| Rendering | `render`, `updateSummary`, `buildCard`, `updateCard` | UI (calculations mixed in) |
| Interaction | `bump`, `bindPress`, `bindDrag`, `initSortable`, `moveHabit` | UI, except `moveHabit` and the "goal reached" check |
| Sheet | `openSheet`, `closeSheet`, `renderPickers`, form handlers | UI, plus add/edit/delete/undo logic |
| Toast | `toast` | UI |
| Day rollover | `refreshIfNewDay` | Mixed |

Logic and UI are interleaved. Separating them is the first refactoring goal (see [mobile-plan.md](mobile-plan.md)).

## Known quirks (as of today)

- Streaks and week dots compare past days against the *current* goal, so editing a goal rewrites history.
- The daily log is never pruned, and deleted habits leave entries behind.
- No export/backup; clearing site data loses everything.
- Tests only cover reordering.
- `CACHE` in `sw.js` must be bumped by hand on every release.
