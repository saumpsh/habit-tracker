# Habit Tap — PWA prototype

Plain HTML/CSS/JS, no build step.

- Tap a card: +1 (with haptics on Android)
- `−` button: −1
- Long-press a card: edit / delete (with Undo)
- Drag the `⋮⋮` handle (or press ↑/↓ when focused): reorder habits
- `+` button: add a habit
- Data is saved in `localStorage`; the 7-dot row shows the last week; 🔥 = streak

## Run locally
    python3 -m http.server 8000

## Test on a phone (HTTPS required)
- Quickest: drag this folder onto https://app.netlify.com/drop and open the URL on your phone.
- Android over USB: run `ssh -L 8000:localhost:8000 <cloudtop>` on your laptop, then go to
  chrome://inspect/#devices → Port forwarding 8000 → localhost:8000, and on the phone open http://localhost:8000.

Install: Android Chrome ⋮ → Install app · iOS Safari Share → Add to Home Screen.

After you change files, bump `CACHE` in `sw.js` so installed copies pick up the update.
