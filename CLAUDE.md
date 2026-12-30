# Weight Tracker

A portable weight log opened from disk (`file://`) by double-clicking `Weight Tracker.html`. Used on a laptop.

## Constraints
- Must work from `file://` in Safari and Chrome. No APIs that Safari lacks, such as the File System Access API.
- Classic `<script src>` files only. No ES modules and no `fetch()` of local files, because browsers block both on `file://`.
- No server, npm, build step, dependencies or network requests. The font is in `app/fonts`.
- Never commit health data: no backups, CSV exports, Apple Health files, or real weights or heights in code, docs or examples.

## Layout
- `app/js/store.js`: data, checks, units, undo, backup and CSV text. `app/js/chart.js`: the graph. `app/js/app.js`: the screen. They load in that order and share `window.WT`.
- `icons/`: Mac icons, 1024 px, drawn to the edges. `ridgeline` is the app's icon and the tab icon; the others are alternatives.

## Data
localStorage `weight-tracker.data`, and backups: `{ app: "weight-tracker", version: 1, settings: { unit: "lb"|"kg", heightCm: number|null }, entries: [{ date: "YYYY-MM-DD", value, unit }] }`.
- One entry per date, sorted. `value` stays as typed in its own `unit`; convert only for display.
- `weight-tracker.meta` holds `changedAt` and `backedUpAt`. `weight-tracker.range` is the chosen graph range. `weight-tracker.data.unread` keeps a copy of anything that could not be read.
- These keys hold real user data. A new version must keep reading what older versions saved.

## Graph
Weigh-ins sit at their real dates. Gaps over 45 days are dotted. The y-axis does not start at zero and always spans at least 8 lb or 4 kg, so small changes don't look dramatic.
