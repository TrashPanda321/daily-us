# Daily Us

**Live app:** https://trashpanda321.github.io/daily-us/

A private photo-a-day app for two people. It runs in the phone's browser, and you add it to the Home Screen so it opens like a normal app, on iPhone and Android alike. It doesn't need a Mac or an app store.

**Every day**
- **Today:** your photo and your partner's, side by side. Theirs stays blurred until you post yours.
- **Question of the day:** the same photo prompt for both of you each day.
- **Extras:** more photos and short video clips (up to 30 seconds) for the day, after the first photo.
- **Decorate:** frames, banners, stickers, holiday decorations, photo filters, and animated effects like falling snow, blinking Christmas lights, flashing pumpkins and sparkling hearts. Everything stays movable, and you can edit a photo after you've sent it.
- **Voice notes:** record a message to go with any photo.
- **Mood and place:** tag how you feel and where you are. Places are optional and rounded to about 1 km.
- **Streaks:** counts the consecutive days you've both posted.

**Together**
- **Reactions:** emoji, comments and voice reactions on each other's photos.
- **Love notes:** a note stays locked until your partner posts their photo for the day.
- **Countdowns:** days until the next time you see each other, or any date you add.
- **Notifications:** when your partner posts, adds extras, edits, reacts or leaves a note, plus an optional daily reminder. Opening the app clears them.
- **Live:** when your partner posts while the app is open, it shows up right away.

**Memories**
- **Days, weeks and months:** every day, newest first, plus weekly and monthly recaps with collages and a mood calendar.
- **On this day:** photos from a week, a month, 6 months and a year ago.
- **Slideshows:** for any day or recap with more than 5 photos, with 3, 4 or 5 seconds per photo and generated background music (piano, dreamy, calm, rain, thunderstorm, nature). Voice notes and clips play in the slideshow too.
- **Trips:** set dates for a trip, and every photo from those days becomes an album with its places and its own slideshow.
- **Milestones:** 16 badges for streaks, days together, photo counts and more.

**Yours**
- **Themes:** 7 colour themes, including Snowy with falling snow. Each phone picks its own.
- **Private:** only the first two accounts become members. Photos, clips and voice notes sit in a private storage bucket that only those two accounts can read. Hidden GPS is removed from photos and videos before upload.

Plain HTML, CSS and JS, with no build step. The backend is [Supabase](https://supabase.com) on its free tier.

## Try it

Open the app with an empty `config.js`, or add `?demo` to the URL. It runs in **demo mode**, with a pretend partner, and nothing leaves the device.

## Set up for real (about 10 minutes)

### 1. Supabase (free)
1. Create an account at supabase.com, then create a **New project**. Choose any name and a strong database password.
2. Open **SQL Editor → New query**, paste the whole of [`supabase/setup.sql`](supabase/setup.sql), and press **Run**.
3. Go to **Authentication → Sign In / Providers → Email**:
   - The easy option: turn **off** "Confirm email". You can then sign up and start right away.
   - If you leave it on, also set **Authentication → URL Configuration → Site URL** to your app's web address (from step 3 below), so the confirmation link opens the app.
4. Go to **Project Settings → API** and copy the **Project URL** and the **anon public** key into `config.js`.
5. **Notifications (optional):**
   1. Go to **Edge Functions → Deploy a new function → Via Editor**. Name it `daily-us-push`, paste in [`supabase/functions/daily-us-push/index.ts`](supabase/functions/daily-us-push/index.ts), and deploy.
   2. In the function's **Details** settings, turn **off** "Verify JWT". The database calls it with its own shared secret instead.
   3. In [`supabase/push.sql`](supabase/push.sql), change `site_url` and `function_url` near the end to your app's address and your project's function address. Then run it in the SQL Editor.

   You don't need to create any keys: the function makes its own push keys on first use and keeps them in the database.
6. **Everything else:** run the remaining files in the SQL Editor, in this order: [`extras.sql`](supabase/extras.sql), [`notify-all.sql`](supabase/notify-all.sql), [`voice.sql`](supabase/voice.sql), [`edit.sql`](supabase/edit.sql), [`mods.sql`](supabase/mods.sql), [`location.sql`](supabase/location.sql). Each feature stays hidden until its file has been run.

### 2. Host it (free)
The app has to be served over HTTPS. Any static host works: GitHub Pages, Netlify or Cloudflare Pages. Upload this folder as it is.

### 3. Install on both phones
- **iPhone (Safari):** open the link, tap **Share → Add to Home Screen**, then open Daily Us from the icon.
- **Android (Chrome):** open the link, then tap **Install** in the app, or **⋮ → Install app**.

Then each of you creates an account. The first two accounts are the album. Anyone who signs up after that sees "This album is full".

## Notes
- **Storage:** photos are resized to about 300 KB each, so the free tier's 1 GB holds roughly 4 years of two photos a day. Voice notes are small, but video clips can be up to 50 MB each, so lots of clips fill it much faster.
- **Pausing:** Supabase pauses free projects after a week with no activity. Using the app daily keeps it awake. If it does pause, press **Restore** in the dashboard.
- **Updates:** after you change app files, bump `VERSION` in `sw.js` so the phones pick up the change.
- **SQL files:** each one is safe to run more than once, so running one again after an update is fine.

## Video clips and location
- **Video clips:** extras only (the first photo of the day is always a photo). Each clip can be up to 30 seconds and 50 MB. The app saves a still frame as its thumbnail.
- **Background music on clips:** pick a sound when you send a clip, or later with **🎵 Music**. The choice is saved with the clip (`extras.edit = { music, sound }`), and the music is generated live while the clip plays, in the viewer and in slideshows. It isn't mixed into the video file, so a clip saved to the camera roll has no added music.
- **Hidden GPS in videos:** phones record where a clip was filmed inside the file. Before upload, `privacy.js` blanks that location (QuickTime `©xyz` / ISO 6709 text and the 3GPP `loci` box) without touching the video itself. Clips sent before this was added still have their location inside.
- **Hidden GPS in photos:** removed automatically, because every photo is redrawn before it's sent.
- **Places (📍):** added only when you tap 📍. Coordinates are rounded to 2 decimals (about 1 km) on the phone before anything is sent or saved, and `location.sql` makes the database enforce that rounding as well. To turn coordinates into a town name, the app sends those rounded coordinates to BigDataCloud's free lookup, with no account and no key. Typed places send nothing.
- **Who can see places:** only the two members, through the same privacy rules as the photos. **Settings → Location privacy → Remove my locations** clears the place from all of your photos and clips.

## Files
| File | What it does |
|---|---|
| `index.html`, `styles.css` | Page and look (light and dark, plus themes) |
| `app.js` | Screens, posting, extras, editing, reactions, notes, countdowns, trips, memories, settings |
| `backend.js` | Supabase data layer, plus the offline demo mode |
| `config.js` | Your Supabase URL and public key |
| `editor.js` | Decorating: frames, banners, stickers, holidays, filters, moving and resizing |
| `frames.js` | Frame artwork, drawn in code |
| `effects.js` | Animated holiday effects that play over photos |
| `filters.js` | Photo filters |
| `recorder.js` | Voice note and voice reaction recording |
| `slideshow.js` | Slideshows and the generated background music |
| `recaps.js` | Weekly and monthly recaps, collages and calendars |
| `daily.js` | Question of the day, on this day, milestones, moods, themes |
| `places.js` | Place tagging and town-name lookup |
| `privacy.js` | Removes location from videos, rounds places |
| `sw.js`, `manifest.webmanifest`, `*.png` | Home Screen install, updates and offline support, notifications |
| `supabase/setup.sql` | Database tables, privacy rules, photo bucket |
| `supabase/push.sql`, `notify-all.sql` | Notifications, daily reminders and their settings |
| `supabase/extras.sql`, `voice.sql`, `edit.sql` | Extra photos, voice notes, re-editable decorations |
| `supabase/mods.sql` | Reactions, love notes, countdowns, trips, moods, places, video clips |
| `supabase/location.sql` | Keeps saved places rounded to about 1 km |
| `supabase/functions/daily-us-push/` | Edge function that sends the push notifications |
| `supabase.js` | Supabase client library (v2.120.0, MIT) |

## License

© 2026 The Daily Us Authors. All rights reserved. This code is public to view but is
not licensed for reuse. See [LICENSE](LICENSE). Third-party components are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
