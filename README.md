# Steady

A calm, private phone app for keeping an eye on nicotine, THC and caffeine, setting goals that feel good to hit, and seeing the money you keep.

- **Tanks you drag:** pods and disposables show as a liquid tank. Drag the level down to log what you used, or up if you set it too low.
- **Bowls:** tap + for each bowl of flower.
- **Caffeine:** one-tap drinks with their milligrams (edit or add your own under More > Drinks), plus a ring that shows today against your goal and roughly how much is still in you.
- **Goals:** make a tank last a set number of days, keep bowls or caffeine under a daily number, or take a break altogether. Goals can ease a little each week if you like.
- **Wins:** streaks, a money jar, a 28-day calendar and badges.
- **Ride out a craving:** a short breathing exercise and a 3-minute timer.
- **Trends:** daily bars against your goal for the last 14 or 30 days.
- **Summary for Flapjack Core (1.1.0-core.2):** More > Summary for Flapjack Core copies or saves a small summary for Morning Prep's Companion: each goal as Habit 1, Habit 2 and so on (never which habit it is), whether today is on track so far, and streak days. No amounts, logs, times, money or notes. Making it changes nothing in Steady.

## Private by design

Everything stays on the phone. There is no account, no sign-in, no tracking and nothing is sent anywhere. Making this code public on GitHub shares the app's code only, never anyone's logs. An optional 4-digit passcode is under More.

Back up under More > Back up, and restore the file the same way. Backups are plain JSON files that only this app reads.

## Install

1. Host the files on GitHub Pages (Settings > Pages > Deploy from a branch > `main` / root).
2. Open the site in Safari on iPhone, tap Share, then **Add to Home Screen**.
3. It works offline after the first open. Updates install themselves; More > Check for updates forces a look.

## Files

- `index.html`, `app.css`, `app.js`: the whole app, no build step and no libraries.
- `sw.js`: offline cache.
- `manifest.webmanifest`, `icons/`: home screen name and icon.
- `tests/core-summary.js`: checks the Flapjack Core summary (`node tests/core-summary.js . [path to Core app/health.js]` with jsdom installed).
- `tests/test1.js`: a jsdom smoke test (`node tests/test1.js .` with jsdom and fake-indexeddb installed).
