# Kraken Faces

Custom faces for the **NZXT Kraken Elite** LCD (640×640, round), shown through NZXT CAM's *Web Integration* mode. It's a static web page with no build step, no account and no tracking.

![The four faces: lava lamp, weather, day planner, Drip the pet](assets/preview.png)

| Face | What it shows |
| --- | --- |
| **Lava lamp** | Blobs whose colour follows CPU (or GPU, or coolant) temperature, from blue to red, and whose speed follows load. A gauge around the edge shows where the temperature sits between cool and hot. |
| **Weather** | A little illustrated world that fills the screen. The sun and moon are where they really are, with the real moon phase, and the land changes with the seasons: blossoms in spring, fireflies on summer nights, falling leaves in autumn, snow that settles in winter. Rain, fog, storms and rainbows come from the live forecast. A cottage lights up after dark and puffs smoke when it's cold. Forecast tiles cover the next 12 hours. |
| **Day planner** | Your schedule as a soft ring around the edge, labelled along the curve. Done blocks fade, and the current one glows and fills up. The middle shows an icon, the time left (a seconds countdown in the last few minutes), what's next and how much of the day remains. Days can have their own schedules. |
| **Drip the pet** | A coolant droplet with a life of his own. No numbers on screen: he pipes up now and then (a temperature, the weather, time left in your block) and reacts when things change, like a game starting, a CPU spike or rain. He sweats under load, games with a controller, types on a laptop, sleeps in a nightcap, stretches on breaks and warns you before meetings. He also looks after you: a wellbeing heart, a break streak that unlocks outfits, water reminders, a snowman when it snows, and outfits for holidays and your birthday. |

You can pin one face or rotate through several, cross-fading between them.

## Put it on the cooler

1. Open the page (your GitHub Pages link) in a browser to set things up: your city, your schedule, which face to show.
2. Copy the link from **Put it on your cooler** at the bottom of the page.
3. In NZXT CAM (4.50 or newer for live PC stats), open your Kraken's LCD settings, choose **Web Integration**, paste the link and apply.

CAM loads the page with `?kraken=1` for the cooler and without it for its settings panel, so you can also change settings from inside CAM. Both views share storage, so changes apply live. The link you paste also carries your settings (`#s=…`), so it works even if you set things up in a different browser. If you change settings in a normal browser later, paste the new link into CAM.

## Hosting on GitHub Pages

Repository **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**. The site appears at `https://<user>.github.io/<repo>/` within a minute or two. The repository has to be public on a free GitHub plan.

## Day planner schedule format

One block per line, `HH:MM Label`. Each block runs until the next line. Finish the day with `End`:

```
09:00 Focus
10:30 Break
10:45 Focus
12:30 Lunch
13:30 Meeting
14:00 Focus
17:30 End
```

The name picks the colour, the icon and how the pet reacts: *Focus/Work/Code* (blue), *Break/Coffee/Walk* (green, and the pet stretches), *Lunch/Dinner* (orange), *Meeting/Standup/Call/Sync/Review* (purple, and the pet warns you beforehand). Anything else gets its own colour.

Different hours on some days? Put that day's lines under a day header. Lines above any header are your normal day:

```
09:00 Focus
...
17:30 End

Fri:
09:00 Standup
09:15 Deep work
13:00 End
```

Headers like `Mon, Wed:` or `Tue-Thu:` work too.

## Drip's wellbeing, streaks and outfits

- **Wellbeing heart:** drains while you use your PC and refills when you take a break. A break is a Break or Lunch block in your schedule, or time away from the PC: it was asleep or locked, or quiet for a while. If you allow it with the button in the settings, the browser's idle detection tells him exactly when you step away. After about two hours without a break he gets sad and asks you to stretch.
- **Streak:** a day counts when you never go much over two hours without a break. Days you barely use the PC don't count either way.
- **Outfits** unlock for good as your best streak grows: flower (1 day), bow (3), headphones (5), top hat (7), crown (10), wizard hat (14), pirate hat (21) and halo (30). He wears the newest one unless you pick another.
- **Water reminders** every 45, 60 or 90 minutes of PC time. The reminder shows on whichever face is up.
- **Snow days:** when it snows where you live, he builds a snowman. It melts once it warms up.
- **Holidays:** party hat and cake on your birthday, New Year confetti, a Valentine's headband, bunny ears for Easter, a witch hat and pumpkin for Halloween (bats on the night), and a Santa hat and tree in December.

The settings page has **Try it** buttons that show each of these in the preview.

## PC lighting sync (experimental)

`rgb/` has a small helper that puts your fans, GPU and RAM on the same colours as the lava lamp through OpenRGB, and can make them follow the temperature. See [rgb/README.md](rgb/README.md) for what it can reach and how to set it up.

## Trying it locally

```bash
python3 -m http.server 8000
```

- `http://localhost:8000/`: settings page with a live preview and sliders for fake PC data
- `http://localhost:8000/?display=1`: the cooler view in a browser, with simulated stats
- `http://localhost:8000/?kraken=1`: exactly what the cooler shows (waits for CAM's data)

## How it works

- `js/monitor.js` registers `window.nzxt.v1.onMonitoringDataUpdate`, which CAM calls once a second. Values are smoothed every frame.
- `js/engine.js` runs one canvas at CAM's target FPS (30 by default) and handles rotation and cross-fades.
- `js/faces/*.js` are the four faces. The lava lamp renders with WebGL (falls back to a low-res software renderer). Each face takes roughly 1–3 ms per frame.
- `js/ui.js` has the shared stat chips and temperature colours.
- Text uses [Nunito](https://github.com/googlefonts/nunito), bundled in `fonts/` (SIL Open Font License).
- **Screen fit** in settings scales everything if your screen crops the edges or shows a border.
- `js/weather.js` fetches from [Open-Meteo](https://open-meteo.com/) every 15 minutes. It sends only your city's coordinates and needs no API key.
- `js/astro.js` handles sun and moon positions. `js/schedule.js` parses the day planner.
- Settings live in `localStorage` and in the link. Nothing is sent anywhere else.

Not affiliated with or endorsed by NZXT.
