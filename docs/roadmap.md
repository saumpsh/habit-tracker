# Roadmap

One ticket = one GitHub issue = one branch = one PR. Do them in order; each depends on the ones before it. Every PR must leave the web app and PWA working, with all tests passing.

```mermaid
flowchart LR
  P1["Phase 1: Tests (1-4)"] --> P2["Phase 2: Refactor (5-7)"] --> P3["Phase 3: Tooling + TypeScript (8-12)"] --> P4["Phase 4: Expo app (13-18)"] --> P5["Later (19-20)"]
```

| # | Ticket | Phase | Size |
|---|---|---|---|
| 1 | Run existing tests in CI | Tests | S |
| 2 | E2E tests: counting, goal, summary, persistence | Tests | S |
| 3 | E2E tests: add, edit, delete, undo | Tests | S |
| 4 | E2E tests: streaks, week dots, day rollover | Tests | M |
| 5 | Split `app.js` into ES modules | Refactor | M |
| 6 | Extract pure logic + unit tests | Refactor | L |
| 7 | Storage adapter + data validation | Refactor | M |
| 8 | Add Vite build to the web app | Tooling | L |
| 9 | Monorepo layout with npm workspaces | Tooling | M |
| 10 | Convert shared core to TypeScript | TypeScript | M |
| 11 | Convert web app to TypeScript | TypeScript | M |
| 12 | Dockerfile for self-hosting (optional) | Tooling | S |
| 13 | Scaffold Expo app using core | Expo | M |
| 14 | Mobile: counting, persistence, haptics | Expo | M |
| 15 | Mobile: card visuals, dark mode, safe areas | Expo | M |
| 16 | Mobile: add, edit, delete, undo | Expo | M |
| 17 | Mobile: drag to reorder | Expo | M |
| 18 | Mobile: day rollover, animations, icon, device build | Expo | M |
| 19 | Export / import data (optional) | Later | M |
| 20 | Expo web experiment (optional) | Later | S |

Sizes: S ≈ an hour or two, M ≈ half a day, L ≈ a day.

---

## Phase 1 — Safety net (tests)

Write tests that describe what the app does **today**, before changing any code. When we refactor later, these tests tell us whether we broke something.

### 1. Run existing tests in CI

**Goal:** Every PR automatically runs the Playwright tests.

- Add `tests/requirements.txt` (pin `playwright`).
- Add `.github/workflows/test.yml`: install Python deps and Chromium, run `python -m unittest discover tests`.
- Update README "Run tests" section.

**Done when:** a PR shows a green check from GitHub Actions; deliberately breaking a test turns it red.
**You'll learn:** GitHub Actions, CI basics.

### 2. E2E tests: counting, goal, summary, persistence

**Goal:** Cover the core tap flow.

- Tap increments count; `−` decrements; never below 0.
- Ring/`done` class appears at goal; summary shows `x/y done`.
- Goal-reached toast appears once when crossing the goal.
- Counts survive a page reload.
- Share helpers (server, page setup) between test files via a `tests/helpers.py`.

**Done when:** new tests pass on current code in CI. No app code changes.

### 3. E2E tests: add, edit, delete, undo

- Add a habit via `+` (name, emoji, goal, colour) → card appears at the end.
- Empty name can't be saved; goal stepper clamps to 1–99.
- Long-press opens edit; changes are saved.
- Delete removes the card; Undo restores it in the same position.
- Escape / scrim tap closes the sheet.

**Done when:** tests pass on current code. No app code changes.

### 4. E2E tests: streaks, week dots, day rollover

- Seed `localStorage` with a known history and freeze the clock (Playwright `page.clock`).
- Streak counts consecutive finished days; today not done yet doesn't break it.
- Week dots mark finished days; today's dot is highlighted.
- Advancing the clock past midnight resets today's counts on screen.

**Done when:** tests pass on current code. No app code changes.
**You'll learn:** controlling time and data in tests.

---

## Phase 2 — Refactor (still plain JS, no build)

Change the *structure* without changing *behaviour*. The Phase 1 tests must stay green with no edits to the tests themselves.

### 5. Split `app.js` into ES modules

**Goal:** Smaller files with clear jobs, using native browser `import`/`export`. No build step yet.

- `index.html` loads `<script type="module" src="src/main.js">`.
- Files such as `src/dates.js`, `src/state.js`, `src/render.js`, `src/gestures.js`, `src/sheet.js`, `src/toast.js`.
- Update the `ASSETS` list and bump `CACHE` in `sw.js`.

**Done when:** behaviour identical, all e2e tests pass, PWA works offline.
**You'll learn:** JavaScript modules.

### 6. Extract pure logic + unit tests

**Goal:** All logic lives in `src/core/` as pure functions with no DOM, `localStorage`, or global `state`.

- Functions take data in and return new data, e.g. `increment(state, habitId, day)`, `streak(habit, log, today)`, `weekDots(habit, log, today)`, `moveHabit(state, from, to)`, `addHabit`, `updateHabit`, `deleteHabit`, `isGoalJustReached(before, after, goal)`.
- "Today" is passed in rather than read from `new Date()` inside the logic.
- UI files call core and then redraw.
- Add a minimal root `package.json` and unit tests using Node's built-in `node:test` (no dependencies).

**Done when:** `src/core/` imports nothing from the browser; unit tests cover every core function; e2e tests still pass.
**You'll learn:** pure functions, unit tests, separating logic from UI.

### 7. Storage adapter + data validation

**Goal:** Prepare for mobile, where storage is asynchronous.

- Define a storage interface in core: `load(): Promise<State | null>`, `save(state): Promise<void>`.
- Web implementation wraps `localStorage`.
- Validate loaded data (bad or missing data falls back to defaults) and add a `version` field for future migrations.
- App boot awaits `load()`.

**Done when:** the storage key and format remain readable (existing users keep their data); a unit test covers corrupt and old-format data.
**You'll learn:** interfaces, async/await, data migrations.

---

## Phase 3 — Tooling and TypeScript

### 8. Add Vite build to the web app

**Goal:** Introduce the build step (still JavaScript, still at repo root).

- Add Vite: `npm run dev`, `npm run build`, `npm run preview`.
- Install SortableJS from npm and delete `vendor/`.
- Replace hand-written `sw.js` with `vite-plugin-pwa` (manifest + generated service worker, no more manual `CACHE` bump).
- Point Playwright tests at the built `dist/` output.
- Update CI to build before testing; update Vercel settings (build command `npm run build`, output `dist`).
- README: new run/deploy instructions.

**Done when:** production deploy works, PWA installs and works offline, all tests pass.
**You'll learn:** bundlers, dev server vs production build, generated service workers.

### 9. Monorepo layout with npm workspaces

**Goal:** Move to the target layout.

- Root `package.json` with `workspaces: ["apps/*", "packages/*"]`.
- `apps/web/` gets the web app; `packages/core/` gets `src/core/` as package `@habit-tap/core`.
- Web imports from `@habit-tap/core`.
- Move tests to their packages; update CI paths and the Vercel root directory (`apps/web`).

**Done when:** `npm install && npm test && npm run build -w apps/web` works from a fresh clone; deploy works.
**You'll learn:** monorepos, workspaces, package boundaries.

### 10. Convert shared core to TypeScript

- Add `tsconfig.json` with `strict` mode.
- Rename to `.ts`; define `Habit`, `DayLog`, `State`, `StorageAdapter` types.
- Switch unit tests to Vitest.
- CI runs `tsc --noEmit` (type check) and unit tests.

**Done when:** no `any` types; type check is green in CI.
**You'll learn:** TypeScript types, strict mode.

### 11. Convert web app to TypeScript

- Convert `apps/web/src` to `.ts`, typing DOM lookups and events.
- Add the web app to the CI type check.

**Done when:** type check, unit and e2e tests all green.

### 12. Dockerfile for self-hosting (optional)

- Multi-stage `Dockerfile`: build with Node, serve `dist/` with nginx (including SPA fallback and correct service-worker caching headers).
- README: `docker build` / `docker run` instructions.

**Done when:** the container serves a working, installable PWA locally.
**You'll learn:** containers, nginx static hosting.

---

## Phase 4 — Expo app

Each ticket adds one slice of the mobile app. Test on a real phone with **Expo Go**.

### 13. Scaffold Expo app using core

- `npx create-expo-app apps/mobile` (TypeScript template).
- Configure Metro (Expo's bundler) for the monorepo so it can import `@habit-tap/core`.
- Show the default habits in a read-only list.

**Done when:** the app runs in Expo Go and imports core; CI type checks it.
**You'll learn:** Expo project structure, Metro, React components.

### 14. Mobile: counting, persistence, haptics

- AsyncStorage implementation of the core storage interface, with a loading state while data loads.
- Tap = +1, `−` button = −1, using core functions.
- `expo-haptics` on tap and on reaching the goal.

**Done when:** counts persist across app restarts.
**You'll learn:** React state (`useState`/`useReducer`), async storage.

### 15. Mobile: card visuals, dark mode, safe areas

- Progress ring (`react-native-svg`), week dots, streak text, summary header.
- Theme colours from core; light/dark via `useColorScheme`.
- `react-native-safe-area-context` for notch/gesture bar.

**Done when:** visually close to the PWA in both themes.

### 16. Mobile: add, edit, delete, undo

- Add/edit sheet (`Modal` or `@gorhom/bottom-sheet`) with name, emoji, goal stepper, colour.
- Long-press opens edit; delete shows an Undo toast.

**Done when:** feature parity with the web sheet.

### 17. Mobile: drag to reorder

- `react-native-draggable-flatlist` with a drag handle; order saved via core `moveHabit`.

**Done when:** reorder works smoothly on iOS and Android and persists.
**You'll learn:** Gesture Handler, Reanimated.

### 18. Mobile: day rollover, animations, icon, device build

- Refresh on new day via `AppState`.
- Pop/celebrate animations (Reanimated).
- 1024px app icon + splash screen.
- First EAS internal build installable on your phone (no store submission).

**Done when:** an installable build runs standalone (without Expo Go).
**You'll learn:** EAS Build, app config.

---

## Later (optional)

### 19. Export / import data

Export to a JSON file and import from one, on web and mobile. Logic in core. Lets users move history between the PWA and the native app.

### 20. Expo web experiment

Run `apps/mobile` with `npx expo start --web` and compare it with `apps/web` (bundle size, feel, offline). Write up findings in `docs/`. No production changes.

---

## Working on a ticket

1. Create the GitHub issue from the ticket text above.
2. Branch: `git checkout -b <number>-short-name` (e.g. `1-ci-tests`).
3. Keep the PR to that ticket's scope; note anything else as a new issue.
4. PR description: what changed, how it was tested, and "Closes #<issue>".
5. Merge only when CI is green.
