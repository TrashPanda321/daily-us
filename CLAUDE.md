# Daily Us: read this first

A private photo-a-day PWA for two people: Daniel (iPhone) and his partner (Android). Vanilla JS ES modules, no build step, no npm deps. GitHub Pages serves `main`. **This repo is public.** The file map is in README.md ("Where things are").

## Check before every push
`node tests/check.js` runs the whole app in guest mode, one section per part, side by side, in about 10 seconds. It serves the repo itself and needs no other server.
- Sections: `modules boot today places editor notes draw chat blur reactions memories settings dropped`. `dropped` makes the connection fail on purpose: nothing may be lost. Name some to run only those: `node tests/check.js notes chat`.
- Options:
  - `--android`: test as a Pixel.
  - `--live`: use real NOAA instead of saved answers.
  - `--lint`: run eslint too.
  - `--shots`: save a picture per section to /tmp/daily-us-shots. A crashed section always saves one.
- When a feature changes, change its section in the same commit. Use selectors from the code, not memory.

## Rules
- Every change: bump `APP_VERSION` in `js/app/state.js` and `VERSION` in `sw.js` together. The `modules` check fails if they differ. New files that must work offline go in `SHELL` in sw.js.
- The CSP stays `script-src 'self'`. `connect-src` allows only Supabase and `https://api.weather.gov`. No CDNs or third-party scripts.
- Data sources:
  - Supabase holds everything shared.
  - NOAA `api.weather.gov` supplies weather and town names: `js/features/weather.js` and `places.js`. NOAA calls Daniel's spot "Union Park, FL", and that is correct.
  - Coordinates are rounded to about 1 km (`privacy.js` `coarsen`) before they leave the phone. Add no other geo or weather service.
- Every upload goes through `putFile` in `data/backend.js`, which retries a dropped connection. A send that fails keeps what was being sent and reopens it (compose, extras, edit). A load that fails keeps what's showing.
- A module never assigns another module's `let`. The owner exports a function. Icons go through `icon(name, emoji)` in `features/look.js`.
- Database change: write `supabase/<name>.sql`. The owner runs it himself in the Supabase SQL editor. The app must keep working until he does (see `shadowSupported`, `pingWeather` in `data/backend.js`).
- Ship: run the checks, commit to `main`, push, then wait for the Pages deploy:
  `gh api "repos/TrashPanda321/daily-us/actions/runs?per_page=1" --jq '.workflow_runs[0] | [.head_sha[0:7], .status, .conclusion] | @tsv'`
- Branches `v1`…`v17` are saved snapshots. Make the next one (`v18`) only when told "save".

## Working with the owner
- Do exactly what's asked and keep it clean. Add nothing unrequested.
- If a request is ambiguous, show the options and let him pick before building.
- Keep replies short. Don't send status chatter.
- Standing:
  - Don't delete the `api.supabase.com` network secret in the Claude environment.
  - Don't rewrite history, force-push, or make the repo private without an OK.
  - Ask before any SQL cleanup.
  - Put nothing personal in requests to outside services.

## Open items
- The love-note "Shadow message" switch (v107) stays: he chose to keep it.
- To do: hide the code. Free route: move hosting to Cloudflare Pages from a private repo (new address, reinstall both phones, add it to Supabase Auth URLs), then make the repo private. Paid route: GitHub Pro keeps Pages on a private repo.
- The Supabase token he pasted earlier has been deleted (Dec 16). `supabase/cleanup.sql` (v164, run) removed orphan reactions, the old "open notes" rule and the old countdown `secret*` columns.
- Blurred-photo covers (v112, `features/cover.js`): his photos open by dragging the key into the keyhole, which plays `art/key-turn.mp4` (ElevenLabs). Each photo gets one of 7 key scenes (`art/key-day-*.webp`, `keyFor`), matching the 7 steam sayings (`steamFor`). Hers open by wiping the steam off. Who gets which cover is `members.cover` (`supabase/covers.sql`), never names.
- Countdown surprises (v162, `supabase/countdown-secrets.sql`): each of you hides your own in `countdown_secrets`; the database only hands over your partner's from its day (Eastern), the app opens it at the minute. The old `secret*` columns on countdowns are removed by cleanup.sql.
- Puzzles (v152, `features/puzzle.js`, `app/puzzles.js`): any photo can be played as a 12-piece jigsaw; one sent as a puzzle (`edit.puzzle`) stays hidden for the partner until solved. Either of you can lock or unlock any photo (`supabase/puzzle-lock.sql`). Solved puzzles and the "new" hearts are kept on the account (`app/marks.js`, `supabase/marks.sql`) as well as the phone. Art (ElevenLabs): `art/puzzle-bg.webp`, `puzzle-finish.webp` (piece texture), `puzzle-cover.webp`, the puzzle icon in `icons3-*`.
- Settings on the account (v158, `app/prefs.js`, `supabase/prefs.sql`, run): theme, holidays, light/dark, look, lock art, passcode hash, nickname, slideshow, milestones seen, saved-to-Photos, the notification nudge, the last drawing paper. The app still reads/writes them in localStorage; prefs.js sends what changed and brings down the account's. A new synced setting: add its key to `KEYS` there.
- Cycle (v168, `app/cycle.js`, `supabase/cycle.sql`): she logs the day each period starts (Settings → 🌸 Cycle); the photo month calendar in Memories marks period days, fertile days and ovulation (no separate card); the app estimates fertile days and ovulation (next start − 14) from her average cycle. Whoever logs first keeps it; only they can change it (the database enforces it). Each of you turns "Show on the month calendar" on for yourself (`daily-us-cycle-show`, synced). Month pages go 3 months ahead while it shows.
- Reaction styles (v183, `supabase/reacts-look.sql`): each of you saves your Look → Reactions pick on `members.reacts_look` (`shareReactLook` in `app/reactions.js`), so the viewer's "who reacted" line shows the other's reactions in the style they picked. Until it's run, everything shows in your own style.
