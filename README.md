# Daily Us

**Live app:** https://trashpanda321.github.io/daily-us/

A private photo-a-day app for two people. It runs in the phone's browser, and you add it to the Home Screen so it opens like a normal app, on iPhone and Android alike. It doesn't need a Mac or an app store.

- **Today:** your photo and your partner's, side by side. Theirs stays blurred until you post yours.
- **Streaks:** counts the consecutive days you've both posted.
- **Memories:** every day, newest first. Tap a day for full-size photos, captions, save or share, or delete your own photo.
- **Live:** when your partner posts while the app is open, their photo appears right away.
- **Private:** only the first two accounts become members. Photos sit in a private storage bucket that only those two accounts can read.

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

### 2. Host it (free)
The app has to be served over HTTPS. Any static host works: GitHub Pages, Netlify or Cloudflare Pages. Upload this folder as it is.

### 3. Install on both phones
- **iPhone (Safari):** open the link, tap **Share → Add to Home Screen**, then open Daily Us from the icon.
- **Android (Chrome):** open the link, then tap **Install** in the app, or **⋮ → Install app**.

Then each of you creates an account. The first two accounts are the album. Anyone who signs up after that sees "This album is full".

## Notes
- **Storage:** photos are resized to about 300 KB each, so the free tier's 1 GB holds roughly 4 years of two photos a day.
- **Pausing:** Supabase pauses free projects after a week with no activity. Using the app daily keeps it awake. If it does pause, press **Restore** in the dashboard.
- **Updates:** after you change app files, bump `VERSION` in `sw.js` so the phones pick up the change.
- **Extra SQL files:** after `setup.sql`, run these in order: `push.sql`, `extras.sql`, `notify-all.sql`, `voice.sql`, `edit.sql`, `mods.sql`, `location.sql`. Each one is safe to run more than once. Features stay hidden until their file has been run.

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
| `index.html`, `styles.css` | Page and look (light and dark) |
| `app.js` | Screens, posting, streaks, memories |
| `backend.js` | Supabase data layer, plus the offline demo mode |
| `config.js` | Your Supabase URL and public key |
| `sw.js`, `manifest.webmanifest`, `*.png` | Home Screen install and offline support |
| `supabase/setup.sql` | Database tables, privacy rules, photo bucket |
| `supabase.js` | Supabase client library (v2.120.0, MIT) |

## License

© 2026 The Daily Us Authors. All rights reserved. This code is public to view but is
not licensed for reuse. See [LICENSE](LICENSE). Third-party components are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
