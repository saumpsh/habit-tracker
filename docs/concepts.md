# Concepts

A plain-language glossary of the ideas this project uses. Each section says what the thing is, why it matters here, and where you'll see it.

## How a website reaches your phone

A website is just files (HTML, CSS, JavaScript, images) sitting on a server. When you open the URL, the browser downloads those files and runs them.

- **HTML** describes what's on the page (`index.html`).
- **CSS** describes how it looks (`styles.css`).
- **JavaScript (JS)** makes it do things (`app.js`).

```mermaid
flowchart LR
  Host["Host (Vercel today)"] -- "sends index.html, styles.css, app.js" --> Browser
  Browser -- "runs app.js, saves data in" --> LS["localStorage (on the phone)"]
```

**Static hosting**: when the server only hands out files and runs no code of its own, that's a *static site*. Habit Tap is one. There's no backend and no database; each user's data lives only in their own browser. Static sites can be served by almost anything: Vercel, Netlify, GitHub Pages, or a web server like nginx on your own VM or in a Docker container.

**localStorage**: a small key/value store built into every browser. Habit Tap saves all its data there as one JSON string. It's per browser and per site: clearing site data erases it, and it isn't shared between devices.

## PWA (Progressive Web App)

A PWA is a normal website plus two extra files that let it behave like an installed app:

| File | What it does |
|---|---|
| `manifest.json` | Tells the phone the app's name, icons, colours, and to open without browser bars ("standalone") |
| `sw.js` (service worker) | A background script that sits between the app and the network. Ours caches every file so the app opens instantly and works offline |

So "the web version" and "the PWA" are the **same code**. The PWA is just the website, installed.

**Cache busting**: the service worker keeps serving old cached files until it sees a new version. Today you do that by hand, bumping `CACHE` in `sw.js`. After the Vite move (below), a plugin generates `sw.js` and this becomes automatic.

## Build step, bundler, Vite

**Today the project is "build-free".** The files in the repo are exactly the files the browser downloads. Vercel just serves them unchanged.

A **build step** is a command that turns the files *you write* into the files *the browser downloads*. We'll need one because:

1. **Browsers can't run TypeScript**, so it must be converted to JavaScript first.
2. **The shared code will live outside the web app's folder.** A browser can only load files from the folder being served, so something has to gather the shared code in.
3. **Installed libraries** (like SortableJS) come from `node_modules/`, which isn't served. Today we work around that by copying the library into `vendor/`.

A **bundler** is the tool that does this: it follows your `import` statements, converts TypeScript, and writes a small set of optimized files. **Vite** is a popular, fast bundler. With Vite you use two commands:

| Command | What it does | Replaces |
|---|---|---|
| `npm run dev` | Local preview that reloads as you edit | `python3 -m http.server 8000` |
| `npm run build` | Writes a `dist/` folder of plain HTML/CSS/JS | (nothing; today there's no build) |

```mermaid
flowchart LR
  Src["Source you write: .ts, .css, .html"] --> Vite["npm run build (Vite)"]
  Core["packages/core (shared .ts)"] --> Vite
  NM["node_modules (e.g. SortableJS)"] --> Vite
  Vite --> Dist["dist/ (plain static files)"]
  Dist --> Any["Any static host: Vercel, Netlify, nginx, container"]
```

The output `dist/` is still a static site, so **hosting stays generic**. On Vercel you set three project settings (root directory, build command, output folder). On your own VM you copy `dist/` behind nginx.

## npm, package.json, node_modules

- **npm** is Node.js's package manager. It installs libraries other people wrote.
- **package.json** lists a project's dependencies and its scripts (`npm run dev`, `npm test`, …).
- **node_modules/** is where installed libraries go. It's never committed to git.
- **package-lock.json** pins exact versions so everyone installs the same thing. It *is* committed.

## TypeScript

TypeScript (TS) is JavaScript plus **type annotations**: you declare what shape your data has, and a checker reports mistakes *before* the code runs.

```ts
type Habit = { id: string; name: string; emoji: string; goal: number; color: string };

function streak(habit: Habit, log: Log, today: Date): number { … }

streak("water", log, new Date()); // ❌ error at check time: "water" is not a Habit
```

You run the checker with `tsc` (the TypeScript compiler). Vite and Expo both understand TypeScript directly.

## Monorepo and workspaces

A **monorepo** is one git repository holding several related projects. **npm workspaces** let those projects depend on each other locally, without publishing anything.

```
habit-tracker/
├── package.json        # lists the workspaces
├── packages/core/      # shared logic, imported by both apps as "@habit-tap/core"
├── apps/web/           # website + PWA (Vite)
└── apps/mobile/        # iOS + Android (Expo)
```

One `npm install` at the root sets up all three.

## React, React Native, Expo

- **React** is a JS library for building UIs out of *components*: functions that take data and return what to show. When data changes, React updates the screen for you, so you don't manually edit the page like `app.js` does today.
- **React Native (RN)** uses React, but instead of HTML elements it draws real **native** iOS/Android views. `<div>` becomes `<View>`, `<button>` becomes `<Pressable>`, and CSS files become JS style objects.
- **Expo** is a toolkit on top of React Native. It handles the hard parts: project setup, running on your phone via the **Expo Go** app, native modules (haptics, storage, SVG…), and building store-ready apps with **EAS Build**.

### Why the UI can't be shared, but the logic can

| Layer | Web | React Native | Shareable? |
|---|---|---|---|
| Logic: streaks, counts, dates, reorder | JS | JS | ✅ Yes, it's plain code |
| Saving data | `localStorage` (instant) | `AsyncStorage` (async) | Same interface, two implementations |
| Screens | HTML + CSS + DOM code | `<View>` + style objects | ❌ No, different building blocks |
| Gestures, drag, haptics | Pointer events, SortableJS, `navigator.vibrate` | Gesture Handler, draggable list, `expo-haptics` | ❌ No |

That's why the plan's first big job is pulling the logic out of `app.js` into code that touches no browser APIs.

## Pure functions and "dependency injection"

A **pure function** only uses its inputs and returns a result. It reads no globals, writes no storage, and doesn't touch the screen. It's easy to test and easy to share.

```js
// Not pure: reads global `state`, writes localStorage
function setCount(id, value) { state.log[today][id] = value; save(); }

// Pure: data in, new data out
function setCount(state, id, day, value) { return { …state, log: { … } }; }
```

**Dependency injection** means passing things like "how to save" or "what's today's date" *in*, instead of hard-coding them. The web app passes a `localStorage` saver; the mobile app passes an `AsyncStorage` saver; tests pass a fake. The logic doesn't care which.

## Tests

| Kind | What it checks | Tool here |
|---|---|---|
| **Unit test** | One function in isolation (e.g. `streak()` gives 3 for three finished days) | Node's built-in `node:test`, later **Vitest** |
| **End-to-end (e2e) test** | The real app in a real browser, clicking like a user | **Playwright** (already used in `tests/`) |

The plan adds e2e tests *before* refactoring. They describe what the app does today, so if a refactor breaks something, a test fails. That safety net is what makes refactoring safe.

**CI (Continuous Integration)**: a service, here **GitHub Actions**, that runs the tests automatically on every pull request, so breakage is caught before merging.

## Docker / containers (optional, later)

A **container** packages an app with everything it needs to run. For a static site, a container is just "nginx + the `dist/` folder", described in a ~5-line `Dockerfile`. It runs the same on your laptop, a VM, or any cloud.
