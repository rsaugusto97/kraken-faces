# PC lighting sync (experimental)

A small helper that keeps your RGB on the same theme as the Kraken Faces lava lamp, and
optionally makes it follow the temperature the way the lamp does.

```
Kraken Faces page (in CAM)  ──GET /state, POST /theme, POST /live──▶  theme_sync.py  ──SDK──▶  OpenRGB  ──▶  GPU / board / RAM
```

## What it can reach on this build

| Part | Controlled by | Through this helper? |
| --- | --- | --- |
| NZXT Kraken Elite 360 (LCD + ring) | NZXT CAM | LCD: yes (it *is* Kraken Faces). Ring: no, set it in CAM. OpenRGB fights CAM over this device, so the helper skips anything named NZXT. |
| Lian Li UNI FAN SL 120 Wireless | L-Connect 3 | No. OpenRGB has no driver for the wireless controller. Save one L-Connect preset per theme. |
| Gigabyte AERO RTX 5070 Ti | OpenRGB, if detected | Only once OpenRGB supports the card (open requests for sibling RTX 50 Gigabyte cards). |
| Aorus Pro Ice motherboard | OpenRGB, if detected | Depends on the exact board; several X870/B850 ICE boards are still open requests. |
| T-Force Delta RGB DDR5 | OpenRGB, if detected | DDR5 on AM5 is not detected yet (open request). Intel boards fare better. |

Run `python theme_sync.py list` to see what OpenRGB actually finds on your PC.

## Set up (Windows)

1. Install [OpenRGB 1.0](https://openrgb.org), run it once as administrator, and in **Settings → Supported Devices** untick the NZXT entries so it leaves the Kraken to CAM. Then **SDK Server → Start Server** (port 6742).
2. `pip install openrgb-python`
3. Optional: copy `config.example.json` to `config.json` and edit it.
4. `python theme_sync.py serve`
5. In the Kraken Faces settings (open them from CAM), turn on **PC lighting → Sync**, and **Live** if you want the lighting to follow the temperature.

Other commands: `python theme_sync.py apply ocean` applies a theme once; `--dry-run` prints what would change.

## API

All on `127.0.0.1:6744`, JSON, CORS open, nothing leaves the PC.

- `GET /state` → `{ theme, updated, themes, targets, live }`
- `POST /theme` `{ "theme": "ocean", "updated": <ms> }` → applies the theme's gradient
- `POST /live` `{ "rgb": [r, g, b] }` → sets every device to one colour (throttled, 2/s by default)

The API is meant to outlive this script: a desktop app can call the same three endpoints, or take this code over.

## Themes

`themes.json` has one entry per lava palette in `js/faces/lava.js` (same ids). `gradient` copies the palette's blob colours; `static` is the single colour to use for the CAM ring and the L-Connect preset.
