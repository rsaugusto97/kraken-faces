# Kraken Faces

Custom faces for the **NZXT Kraken Elite** LCD (640×640, round), shown through NZXT CAM's *Web Integration* mode. It's a static web page with no build step, no account and no tracking.

![The four faces: lava lamp, weather porthole, day planner, pet](assets/preview.png)

| Face | What it shows |
| --- | --- |
| **Lava lamp** | Blobs whose colour follows CPU (or GPU, or coolant) temperature, from blue to red, and whose speed follows load. The number is optional. |
| **Weather porthole** | A ship's window onto your real sky. The sun and moon are where they actually are, with the real moon phase. Clouds, rain, snow, fog and lightning come from the live forecast. Shows the temperature, high/low, and the next 12 hours. |
| **Day planner** | Your schedule as a ring. Shows the current block, time left in it, what's next and how much of the day is left. The inner ring pulses amber a few minutes before a block ends. Shows the next start time after hours and on days off. |
| **Drip the pet** | A coolant droplet that sweats under load, overheats when your CPU does, gets star-eyed when you game, and sleeps at night. It stretches on breaks and warns you before meetings. Carries an umbrella when it rains, wears a beanie when it's cold, and sunglasses when it's sunny. |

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

The name picks the colour and how the pet reacts: *Focus/Work/Code* (blue), *Break/Lunch/Walk/Coffee* (green, and the pet stretches), *Meeting/Standup/Call/Sync/Review* (purple, and the pet warns you beforehand). Anything else gets its own colour.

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
- `js/weather.js` fetches from [Open-Meteo](https://open-meteo.com/) every 15 minutes. It sends only your city's coordinates and needs no API key.
- `js/astro.js` handles sun and moon positions. `js/schedule.js` parses the day planner.
- Settings live in `localStorage` and in the link. Nothing is sent anywhere else.

Not affiliated with or endorsed by NZXT.
