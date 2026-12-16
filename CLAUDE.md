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
- Branches `v1`…`v15` are saved snapshots. Make the next one (`v16`) only when told "save".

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
- `supabase/shadow.sql` was fixed in v109: since v105 it had made drawings notify as a locked love note. He needs to re-run it.
- In v109, voice notes and clips stopped being cached as `image/jpeg`. This is probably why they wouldn't replay on iPhone, but it can't be tested here (no WebKit).
- The love-note "Shadow message" switch (v107, `notes.js` + `supabase/shadow.sql`) was not what he asked for. He hasn't decided whether to remove it.
- It's unknown whether `supabase/weather.sql`'s `ping_weather()` part was run. If not, Ping shows "Run the new weather SQL first".
- Blurred-photo covers (v112, `features/cover.js`): his photos open by dragging the key into the keyhole, which plays `art/key-turn.mp4` (ElevenLabs). Hers open by wiping the steam off. Who gets which cover is `members.cover` (`supabase/covers.sql`), never names. He needs to run that SQL.
- Countdown times (v137, `supabase/countdown-time.sql`): until he runs it, the Time box is hidden and countdowns count to midnight.
