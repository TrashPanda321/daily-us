# Daily Us

© 2026 The Daily Us Authors. All rights reserved. This code is not licensed for reuse; see [LICENSE](LICENSE).

## Where things are

| Path | What it is |
| --- | --- |
| `index.html` | The page. Loads the stylesheets in `css/` (in order) and `js/main.js`. |
| `css/` | The styles, one file per screen or feature, numbered in the order they load. |
| `sw.js` | Service worker: keeps the app working offline. Bump `VERSION` here and `APP_VERSION` in `js/app/state.js` together on every change. |
| `js/main.js` | Where the app starts: signing in, first load, coming back to the app. |
| `js/app/` | One file per part of the app: `views.js` (Today, Memories, Settings), `chat.js`, `notes.js`, `viewer.js`, `blur.js`, `events.js` (every tap and form), and so on. Each file says what it's for on its first lines. |
| `js/features/` | Bigger standalone pieces: the photo editor, drawing pad, app lock, slideshow, recorder, collages, holiday effects, and `look.js` (the Settings → Look pictures). |
| `js/data/` | `backend.js` picks the data layer: `supabase-backend.js` (the real one) or `demo-backend.js` (keeps everything on the phone); `shared.js` holds what both use. |
| `js/config.js` | The Supabase project address and public key. |
| `js/mode.js` | Light / dark mode, applied before the page draws. |
| `js/vendor/` | supabase-js (see `THIRD_PARTY_NOTICES.md`). |
| `art/` | The Look pictures, in pink heart and red satin: backgrounds, envelopes, empty photo spots, and the 4 × 4 icon and milestone badge sheets. |
| `tests/check.js` | Every part of the app checked in guest mode, in about 10 seconds: `node tests/check.js` (options at the top of the file). |
