#!/usr/bin/env python3
"""Kraken Faces theme sync: one theme for the cooler screen and the PC's RGB.

Prototype. Runs on the PC next to NZXT CAM. It keeps the current theme (one of the
lava-lamp palettes) and pushes it to:

  * OpenRGB, through its SDK server (Settings > SDK Server > Start, port 6742), for
    every device OpenRGB can see. Needs `pip install openrgb-python`.
  * The Kraken Faces page itself: the page polls GET /state and switches palette, and
    can POST its live lava colour so the RGB breathes with the CPU temperature.

The HTTP API (GET /state, POST /theme, POST /live) is small on purpose, so a future
desktop app (Drip) can drive the same lighting, or absorb this module whole.

Usage:
  python theme_sync.py list                 # themes, and what OpenRGB can see
  python theme_sync.py apply ocean          # apply once and exit
  python theme_sync.py serve                # run the small local server (127.0.0.1:6744)
  python theme_sync.py serve --dry-run      # same, but only print what it would do

Only the Python standard library is needed, plus openrgb-python for OpenRGB.
"""

from __future__ import annotations

import argparse
import json
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
THEMES = json.loads((HERE / "themes.json").read_text(encoding="utf-8"))
THEMES.pop("_comment", None)

DEFAULT_CONFIG = {
    "port": 6744,
    "openrgb": {"enabled": True, "host": "127.0.0.1", "port": 6742, "skip_devices": ["NZXT"]},
    "live": {"max_updates_per_second": 2},
}


def load_config() -> dict:
    cfg = json.loads(json.dumps(DEFAULT_CONFIG))
    path = HERE / "config.json"
    if path.exists():
        user = json.loads(path.read_text(encoding="utf-8"))
        for k, v in user.items():
            if isinstance(v, dict) and isinstance(cfg.get(k), dict):
                cfg[k].update(v)
            elif not k.startswith("_"):
                cfg[k] = v
    return cfg


# ---------- colour helpers ----------

def hex_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def ramp(stops: list, t: float) -> tuple[int, int, int]:
    """Same as ramp() in js/util.js: piecewise-linear colour at t in 0..1."""
    t = min(1.0, max(0.0, t))
    pts = [(p, hex_rgb(c)) for p, c in stops]
    if t <= pts[0][0]:
        return pts[0][1]
    for (p0, c0), (p1, c1) in zip(pts, pts[1:]):
        if t <= p1:
            u = 0 if p1 == p0 else (t - p0) / (p1 - p0)
            return tuple(round(a + (b - a) * u) for a, b in zip(c0, c1))  # type: ignore[return-value]
    return pts[-1][1]


def gradient(stops: list, n: int) -> list[tuple[int, int, int]]:
    if n <= 1:
        return [ramp(stops, 0.5)] * max(n, 0)
    return [ramp(stops, i / (n - 1)) for i in range(n)]


# ---------- OpenRGB ----------

class OpenRGBTarget:
    name = "OpenRGB"

    def __init__(self, cfg: dict, dry: bool):
        self.cfg, self.dry = cfg, dry
        self.client = None
        self.devices: list = []
        self.lock = threading.Lock()

    def connect(self) -> bool:
        if self.client is not None:
            return True
        try:
            from openrgb import OpenRGBClient  # type: ignore
        except ImportError:
            print("[openrgb] openrgb-python is not installed: pip install openrgb-python")
            return False
        try:
            self.client = OpenRGBClient(self.cfg["host"], int(self.cfg["port"]), "Kraken Faces")
        except Exception as e:  # noqa: BLE001 (connection refused, protocol errors…)
            print(f"[openrgb] can't reach the SDK server at {self.cfg['host']}:{self.cfg['port']}: {e}")
            return False
        skip = [s.lower() for s in self.cfg.get("skip_devices", [])]
        self.devices = [d for d in self.client.devices if not any(s in d.name.lower() for s in skip)]
        for d in self.devices:
            self._direct_mode(d)
        return True

    @staticmethod
    def _direct_mode(dev) -> None:
        # "Direct" lets us set LEDs without the device's own effect running; fall back to static.
        names = [m.name.lower() for m in dev.modes]
        for want in ("direct", "static"):
            if want in names:
                try:
                    dev.set_mode(want)
                except Exception:  # noqa: BLE001
                    pass
                return

    def describe(self) -> list[str]:
        if not self.connect():
            return []
        return [f"{d.name} ({d.type.name.lower()}, {len(d.leds)} LEDs)" for d in self.devices]

    def _each(self, colors_for):
        from openrgb.utils import RGBColor  # type: ignore
        with self.lock:
            for d in self.devices:
                cols = colors_for(len(d.leds))
                if self.dry:
                    continue
                try:
                    d.set_colors([RGBColor(*c) for c in cols], fast=True)
                except Exception as e:  # noqa: BLE001
                    print(f"[openrgb] {d.name}: {e}")
                    self.client = None  # reconnect next time

    def apply_theme(self, theme_id: str, theme: dict) -> None:
        if not self.connect():
            return
        print(f"[openrgb] {theme['name']} gradient on {len(self.devices)} device(s)")
        self._each(lambda n: gradient(theme["gradient"], n))

    def live_color(self, rgb: tuple[int, int, int]) -> None:
        if not self.connect():
            return
        self._each(lambda n: [rgb] * n)


# ---------- controller ----------

class Controller:
    def __init__(self, cfg: dict, dry: bool):
        self.cfg = cfg
        self.targets = []
        if cfg["openrgb"].get("enabled", True):
            self.targets.append(OpenRGBTarget(cfg["openrgb"], dry))
        self.theme = "thermal"
        self.updated = 0  # ms since epoch, same clock as the page's settings.updated
        self.live = None
        self._last_live = 0.0

    def set_theme(self, theme_id: str, updated: int | None = None) -> None:
        if theme_id not in THEMES:
            raise KeyError(theme_id)
        self.theme = theme_id
        self.updated = int(updated or time.time() * 1000)
        self.live = None
        for t in self.targets:
            t.apply_theme(theme_id, THEMES[theme_id])

    def set_live(self, rgb: tuple[int, int, int]) -> None:
        gap = 1.0 / max(0.2, float(self.cfg["live"].get("max_updates_per_second", 2)))
        now = time.monotonic()
        if now - self._last_live < gap or rgb == self.live:
            return
        self._last_live, self.live = now, rgb
        for t in self.targets:
            t.live_color(rgb)

    def state(self) -> dict:
        return {"theme": self.theme, "updated": self.updated, "themes": THEMES,
                "targets": [t.name for t in self.targets], "live": self.live}


def make_handler(ctl: Controller):
    class Handler(BaseHTTPRequestHandler):
        def _send(self, code: int, body: dict | None = None) -> None:
            data = json.dumps(body or {}).encode()
            self.send_response(code)
            # The page is served from GitHub Pages (or localhost) and runs inside CAM.
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            # Chrome's Private/Local Network Access preflight for public page -> localhost.
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_OPTIONS(self):  # noqa: N802
            self._send(204)

        def do_GET(self):  # noqa: N802
            if self.path.split("?")[0] == "/state":
                self._send(200, ctl.state())
            else:
                self._send(404, {"error": "not found"})

        def do_POST(self):  # noqa: N802
            try:
                n = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(min(n, 4096)) or b"{}")
            except (ValueError, json.JSONDecodeError):
                return self._send(400, {"error": "bad json"})
            path = self.path.split("?")[0]
            if path == "/theme":
                try:
                    ctl.set_theme(str(body.get("theme")), body.get("updated"))
                except KeyError:
                    return self._send(400, {"error": "unknown theme"})
                return self._send(200, ctl.state())
            if path == "/live":
                c = body.get("rgb")
                if not (isinstance(c, list) and len(c) == 3 and all(isinstance(x, (int, float)) for x in c)):
                    return self._send(400, {"error": "rgb must be [r, g, b]"})
                ctl.set_live(tuple(max(0, min(255, int(x))) for x in c))  # type: ignore[arg-type]
                return self._send(200, {"ok": True})
            self._send(404, {"error": "not found"})

        def log_message(self, fmt, *args):  # keep the console for our own messages
            pass

    return Handler


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["list", "apply", "serve"])
    ap.add_argument("theme", nargs="?", default=None)
    ap.add_argument("--dry-run", action="store_true", help="print what would change, touch nothing")
    a = ap.parse_args(argv)
    cfg = load_config()
    ctl = Controller(cfg, a.dry_run)

    if a.command == "list":
        print("Themes:", ", ".join(f"{k} ({v['name']})" for k, v in THEMES.items()))
        for t in ctl.targets:
            if isinstance(t, OpenRGBTarget):
                devs = t.describe()
                print(f"OpenRGB devices ({len(devs)}):")
                for d in devs:
                    print("  -", d)
        return 0

    if a.command == "apply":
        if a.theme not in THEMES:
            print("Pick a theme:", ", ".join(THEMES))
            return 2
        ctl.set_theme(a.theme)
        return 0

    if a.theme:
        ctl.set_theme(a.theme)
    port = int(cfg.get("port", 6744))
    srv = ThreadingHTTPServer(("127.0.0.1", port), make_handler(ctl))
    print(f"Theme sync on http://127.0.0.1:{port}  (targets: {', '.join(t.name for t in ctl.targets) or 'none'})")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
