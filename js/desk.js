// Drip's desktop home: the Drip app shows this page behind your desktop icons.
// It runs Drip's brain (brain.js) and draws his world (worlds/*) with Drip in it,
// walking between the spots of his room and doing things there.

import createPet from './faces/pet.js';
import { createBrain } from './brain.js';
import { sys, stepMonitor, setSys } from './monitor.js';
import { tickWeather, weather } from './weather.js';
import { dayStatus } from './schedule.js';
import { nowLine, outlookLine } from './companion.js';
import { clamp, fmtDuration, fmtMins } from './util.js';
import { TIER_COLOR, isBedtime } from './care.js';
import { createAquariumDesk } from './worlds/aquarium4.js';
import { createWalker } from './worlds/walker.js';
import { createFx } from './worlds/fx.js';
import { createRoomDesk } from './worlds/room.js';
import { book, noticeBoard, speechBubble, wateringCan } from './worlds/common.js';
import { weatherPanel } from './worlds/weatherpanel.js';
import { createShelter } from './worlds/shelter.js';
import { createAdventures } from './adventures.js';
const TOP = 200; // extra space above Drip in his sprite box

const WORLDS = { aquarium: createAquariumDesk, room: createRoomDesk };

/**
 * Start the desktop on a canvas. `getSettings` returns current settings; `applySettings`
 * is called with newer settings from the hub. `size()` returns { W, H } in CSS pixels.
 */
// Weather big enough that Drip drops what he's doing to live through it (js/reefstate.js).
const HERO_WEATHER = new Set(['rain', 'heavyrain', 'storm', 'hail', 'snow', 'extremecold', 'windy', 'fog', 'smoke', 'nightrain', 'nightsnow']);

export function startDesk(canvas, { hub, getSettings, applySettings, size, timeOffset = () => 0, forcePeek = false, still = false, clean = false }) {
  const g = canvas.getContext('2d', { alpha: false });
  const brain = createBrain(hub, { getSettings, applySettings });
  const pet = createPet();
  const worlds = {};
  const worldOf = (id) => worlds[id] || (worlds[id] = (WORLDS[id] || WORLDS.aquarium)());

  const box = document.createElement('canvas');
  const bg = box.getContext('2d');
  const drip = { said: 0 };
  // the water world's light: sun shafts, caustics and a soft wobble, drawn by the GPU on top
  let fx = null;
  let ui = null;
  try {
    const glc = document.createElement('canvas');
    glc.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none';
    canvas.after(glc);
    fx = createFx(glc);
    fx.canvas = glc;
    // words (the notice board, speech) go on top of the water's light, kept crisp
    ui = document.createElement('canvas');
    ui.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none';
    glc.after(ui);
  } catch {
    fx = null; // no WebGL2: the plain picture is fine
  }
  const walker = createWalker();
  const shelter = createShelter();
  const speech = { text: '', alpha: 0, headY: 0 };
  let t = 0;
  let last = performance.now();
  let L = null;
  let lastHit = null;
  // the weather peek: pops out when there's news, or when you ask (tray, click the board)
  const peek = { open: 0, pinned: false, until: 0, news: 0, req: 0, board: null, rect: null };
  // the mouse in his world (from the app's hook when he's the wallpaper, or the page's own events)
  const mouse = { x: -1, y: -1, in: false, down: false, sx: 0, sy: 0, downT: 0, onDrip: false, grabbed: false, movedAt: -99, stillT: 0, awayT: 99 };
  // little outings on his own: off to another bit of sand for a look around, then back
  const wander = { at: 8 + Math.random() * 10, until: 0, spot: null };
  const adv = createAdventures();
  const look = { x: 0, y: 0, until: 0 };
  let grabSent = 0;
  let grabKey = '';

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    t += dt;
    const settings = getSettings();
    const { W, H, dpr } = size();
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    tickWeather(settings);
    // PC stats: from the cooler (CAM) when it's on, else what the app measures.
    const mon = brain.mon;
    const s = brain.sys;
    if (mon) setSys(mon);
    else if (s && s.cpu != null) setSys({ cpuLoad: s.cpu / 100, ramPct: s.ram != null ? s.ram / 100 : null });
    stepMonitor(dt);

    const date = new Date(Date.now() + timeOffset());
    const env = { settings, sys, dt, t, now: date, kraken: false, dayStatus: dayStatus(settings.day, date) };
    const { care } = brain.step(env);
    env.care = care;
    env.home = brain.home;

    const world = worldOf(settings.pet.world);
    L = world.layout(W, H, dpr);

    // ---- where is Drip in the room? He comes down the pipe, hops about, and goes back up ----
    // big weather (rain, hail, a blizzard, a gale...) comes first: he stops what he's doing,
    // comes front and centre and lives through it with you
    const reefId = world.reef ? world.reef.id : null;
    const hero = HERO_WEATHER.has(reefId);
    // at bedtime (and nothing more pressing outside) he goes to bed in his clam
    const bedtime = !hero && L.spots.bed && isBedtime(env.now, settings.pet) && !env.doing;
    const act = hero ? null : bedtime ? { id: 'nap', spot: 'bed' } : brain.activity;
    // keeping you company (no cooler): front and centre, doing what you do
    let spotKey = env.doing || hero ? 'middle' : act ? act.spot : 'middle';
    if (!L.spots[spotKey]) spotKey = 'middle';
    // now and then he gets up for a wander (not in big weather, at bedtime or asleep)
    const canWander = !hero && !bedtime && !(act && act.id === 'nap') && walker.D.phase === 'here';
    if (wander.spot && t > wander.until) {
      wander.spot = null;
      wander.at = t + (env.doing ? 40 : 18) + Math.random() * 30;
    } else if (!wander.spot && !adv.active && canWander && t > wander.at && !env.doing && world.play) {
      // you're looking at the desktop: a proper outing, not a quick look
      adv.start(null, t);
    } else if (!wander.spot && !adv.active && canWander && t > wander.at) {
      const PLAY = ['chest', 'vent', 'castle', 'wreck', 'cave', 'arch'];
      const far = (k) => Math.abs(L.spots[k].x - walker.D.x) > 150 * L.u;
      const opts = Object.keys(L.spots).filter((k) => /^w\d$/.test(k) && far(k));
      // the places to play come up more often than just a look around
      for (const k of PLAY) if (L.spots[k] && far(k) && k !== wander.last) opts.push(k, k, k);
      if (opts.length) {
        wander.spot = opts[Math.floor(Math.random() * opts.length)];
        wander.last = wander.spot;
        wander.played = false;
        wander.until = t + 7 + Math.random() * 8;
        if (env.doing && Math.random() < 0.5) pet.say(['Stretch break!', 'Back in a sec', 'Just looking around'][Math.floor(Math.random() * 3)], 2.5);
      } else wander.at = t + 10;
    }
    if (wander.spot && !hero && !bedtime) spotKey = wander.spot;
    // an outing runs step by step; anything bigger (weather, bedtime, an app in front, being
    // picked up) calls it off
    if (adv.active) {
      if (hero || bedtime || env.doing || walker.held || walker.flying || brain.where !== 'desk') adv.stop();
      else {
        adv.step({ t, L, walker, pet, world });
        if (adv.spot && L.spots[adv.spot]) spotKey = adv.spot;
        if (!adv.active) wander.at = t + 12 + Math.random() * 25;
      }
    }
    // there: play
    if (walker.busy) wander.until = Math.max(wander.until, t + 2.5);
    if (wander.spot && !wander.played && walker.D.phase === 'here' && walker.D.target === wander.spot) {
      wander.played = true;
      const pg = world.play;
      const what = wander.spot;
      if (pg && what === 'vent') {
        if (walker.ride()) pet.say(['Wheee!', 'Bubble ride!', 'Up I go!'][Math.floor(Math.random() * 3)], 2.4);
      } else if (pg && (what === 'wreck' || what === 'cave' || what === 'arch')) {
        const door = what === 'wreck' ? pg.wreckDoor(L) : what === 'cave' ? pg.caveDoor(L) : pg.archDoor(L);
        world.visiting = what;
        if (door) walker.visit(door, what === 'arch' ? 0.2 : 5 + Math.random() * 5);
        pg.play(what, L);
        if (what === 'cave' && Math.random() < 0.5) pet.say(['Ooh, spooky…', 'Anyone in here?', 'Exploring!'][Math.floor(Math.random() * 3)], 2.4);
      } else if (pg && (what === 'chest' || what === 'castle')) {
        const line = pg.play(what, L);
        pet.act(what === 'castle' ? 'dance' : 'look');
        if (line) setTimeout(() => pet.say(line, 3), 900);
        wander.until = t + 6;
      }
    }
    // lightning: he takes cover in his clam until the storm quiets down
    const D0 = walker.D;
    const cover = shelter.step(dt, { want: !!world.wantHide && walker.here, atBed: D0.phase === 'here' && D0.target === 'bed' });
    if (cover.spot && L.spots[cover.spot]) spotKey = cover.spot;
    if (cover.act) pet.act(cover.act);
    env.travel = walker.step(dt, L, world, { want: brain.where === 'desk' ? 'here' : 'gone', spot: spotKey });
    const D = walker.D;
    const doing = cover.inside ? 'hide' : D.phase === 'here' && act && !env.doing && !wander.spot ? act.id : null;
    env.drip = { ...walker.info(L), doing, peek: cover.hide.peek };
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    world.back(g, env, L);
    for (const ev of L.events || []) {
      pet.act(ev);
      if (ev === 'flinch') walker.kick(1.2);
    }

    // ---- draw Drip (the same Drip as the cooler's, without his tank) ----
    const S = L.scale;
    // room above his head for a hat when he stretches tall
    const px = Math.ceil(640 * S * dpr);
    const py = Math.ceil((640 + TOP) * S * dpr);
    if (box.width !== px || box.height !== py) {
      box.width = px;
      box.height = py;
    }
    bg.setTransform(1, 0, 0, 1, 0, 0);
    bg.clearRect(0, 0, px, py);
    bg.setTransform(S * dpr, 0, 0, S * dpr, 0, TOP * S * dpr);
    // he glances at whatever's swimming by
    let lookAt = null;
    // the mouse: when it moves near him he watches it; something you just touched, too
    mouse.stillT = mouse.in ? t - mouse.movedAt : 99;
    if (mouse.in && mouse.stillT < 4 && Math.hypot(mouse.x - D.x, mouse.y - D.y) < 900 * L.u) L.lookAt = { x: mouse.x, y: mouse.y };
    if (t < look.until) L.lookAt = { x: look.x, y: look.y };
    if (walker.held) L.lookAt = { x: D.x, y: D.y + 400 * L.u };
    if (L.lookAt) {
      const k = 260 * L.u;
      lookAt = [clamp((L.lookAt.x - D.x) / k, -1, 1) * 11, clamp((L.lookAt.y - env.drip.headY) / k, -1, 1) * 7];
    }
    const petEnv = {
      ...env,
      bare: true,
      hud: false,
      stay: true,
      noShadow: true,
      lookAt,
      indoors: !!world.indoors,
      underwater: world.id === 'aquarium',
      forceMood: doing === 'nap' ? 'sleep' : null,
      hide: cover.hide,
      chill: world.chill || 0,
      reef: world.reef ? { ...world.reef, tink: world.sets ? world.sets.tink : 0 } : null,
      doing: cover.inside || wander.spot || !walker.D.phase.match(/here|walk/) ? null : env.doing,
      speechOut: speech,
      companion: env.companion,
    };
    if (brain.say && brain.say.where !== 'cooler' && brain.say.id !== drip.said) {
      drip.said = brain.say.id;
      if (walker.here) pet.say(brain.say.text, 5);
    }
    pet.render(bg, petEnv);
    // his shell held up in a hailstorm: the stones bounce off it
    world.shield = pet.shieldOn && walker.here ? { x: D.x, y: env.drip.headY - 70 * L.u, w: 280 * L.u } : null;
    walker.draw(g, box, L, dt, { top: TOP, noShadow: doing === 'read' || doing === 'nap' || doing === 'hide', tremble: cover.hide.k * (1 - cover.hide.peek * 0.6), crouch: cover.hide.k * (1 - cover.hide.peek), sink: cover.inside ? cover.hide.k * (1 - cover.hide.peek * 0.55) * 95 * L.u : 0, clipY: cover.inside && L.spots.bed ? L.spots.bed.y + 24 * L.u : null });
    // the world's lights on him: each paints a glow on the side of him that faces it
    const lights = world.lights && walker.here ? world.lights(L) : [];
    if (lights.length) {
      const lb = (drip.lit ||= document.createElement('canvas'));
      if (lb.width !== box.width || lb.height !== box.height) {
        lb.width = box.width;
        lb.height = box.height;
      }
      const lg = lb.getContext('2d');
      lg.setTransform(1, 0, 0, 1, 0, 0);
      lg.globalCompositeOperation = 'copy';
      lg.drawImage(box, 0, 0);
      lg.globalCompositeOperation = 'source-in';
      lg.fillStyle = '#000';
      lg.fillRect(0, 0, lb.width, lb.height);
      lg.globalCompositeOperation = 'lighter';
      // Drip's middle, in the box and on screen
      const bx = lb.width / 2;
      const by = lb.height * 0.72;
      const cy = (Number.isFinite(env.drip.headY) ? env.drip.headY : D.y - 160 * L.u) + 70 * L.u;
      let any = false;
      for (const li of lights) {
        if (!Number.isFinite(li.x) || !Number.isFinite(li.y)) continue;
        const dx = li.x - D.x;
        const dy = li.y - cy;
        const d = Math.hypot(dx, dy) || 1;
        const a = li.a * clamp(1 - d / li.range);
        if (a < 0.02) continue;
        any = true;
        const r = lb.width * 0.3;
        const nx = dx / d;
        const ny = dy / d;
        const gr = lg.createLinearGradient(bx + nx * r, by + ny * r, bx - nx * r * 0.2, by - ny * r * 0.2);
        gr.addColorStop(0, `rgba(${li.col},${Math.min(1, a)})`);
        gr.addColorStop(0.45, `rgba(${li.col},${Math.min(1, a) * 0.25})`);
        gr.addColorStop(1, `rgba(${li.col},0)`);
        lg.fillStyle = gr;
        lg.fillRect(0, 0, lb.width, lb.height);
      }
      if (any) {
        // keep it to his silhouette
        lg.globalCompositeOperation = 'destination-in';
        lg.drawImage(box, 0, 0);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.8;
        walker.draw(g, lb, L, 0, { top: TOP, noShadow: true, tremble: cover.hide.k * (1 - cover.hide.peek * 0.6), crouch: cover.hide.k * (1 - cover.hide.peek), sink: cover.inside ? cover.hide.k * (1 - cover.hide.peek * 0.55) * 95 * L.u : 0, clipY: cover.inside && L.spots.bed ? L.spots.bed.y + 24 * L.u : null });
        g.restore();
      }
    }
    // props in front of / beside him
    if (doing === 'garden') {
      g.save();
      g.translate(D.x - D.facing * 70 * L.u, D.y - 80 * L.u);
      g.scale(-D.facing, 1);
      wateringCan(g, 0, 0, 1.1 * L.u, 0.45 + Math.sin(t * 2) * 0.12, t);
      g.restore();
    }
    if (doing === 'read' && !world.drawsBook) book(g, D.x, D.y - 70 * L.u, 0.9 * L.u, t);
    lastHit = walker.here ? { x: D.x, y: D.y - 110 * L.u, r: 120 * L.u } : null;
    if (D.landed && drip.thrown) {
      drip.thrown = false;
      if (D.impact > 0.75) pet.act('flinch');
      else pet.say(['Wheee! Again!', 'That was fun!', 'Woo!', 'Hehe, dizzy…'][Math.floor(Math.random() * 4)], 2.5);
    }
    world.cursor = mouse.in ? { x: mouse.x, y: mouse.y, still: mouse.stillT } : null;
    // tell the app where his touchable things are, so a press on them is his, not Explorer's
    if (hub && t - grabSent > 0.2) {
      const k = window.devicePixelRatio || 1;
      const S = L.scale;
      const r = [];
      if (walker.here) r.push([D.x - 150 * S, D.y - 340 * S, 300 * S, 360 * S]);
      if (L.spots.bed && world.id === 'aquarium') r.push([L.spots.bed.x - 130 * L.u, L.spots.bed.y - 110 * L.u, 260 * L.u, 150 * L.u]);
      if (peek.board) r.push([peek.board.x, peek.board.y, peek.board.w, peek.board.h]);
      if (peek.open > 0.5 && peek.rect) r.push([peek.rect.x, peek.rect.y, peek.rect.w, peek.rect.h]);
      const rr = r.map((q) => q.map((v) => Math.round(v * k)));
      const key = rr.map((q) => q.map((v) => v >> 3).join(',')).join(';');
      if (key !== grabKey || t - grabSent > 2) {
        grabKey = key;
        hub.send({ t: 'grab', r: rr });
      }
      grabSent = t;
    }

    world.front(g, env, L);
    // smoke tints the whole reef amber; Drip, close to us, keeps his own colour
    const smokeK = world.sets ? world.sets.K.smoke : 0;
    if (smokeK > 0.02 && walker.here) {
      g.save();
      g.globalCompositeOperation = 'color';
      g.globalAlpha = Math.min(1, smokeK * 0.3);
      walker.draw(g, box, L, 0, { top: TOP, noShadow: true, tremble: cover.hide.k * (1 - cover.hide.peek * 0.6), crouch: cover.hide.k * (1 - cover.hide.peek), sink: cover.inside ? cover.hide.k * (1 - cover.hide.peek * 0.55) * 95 * L.u : 0, clipY: cover.inside && L.spots.bed ? L.spots.bed.y + 24 * L.u : null });
      g.restore();
    }
    // at night he glows softly, a drop of light in the dark water
    if (L.o && L.o.dark > 0.2 && walker.here && settings.pet.world !== 'room') {
      g.save();
      g.globalAlpha = 0.45 * L.o.dark;
      walker.draw(g, box, L, 0, { top: TOP, noShadow: true, tremble: cover.hide.k * (1 - cover.hide.peek * 0.6), crouch: cover.hide.k * (1 - cover.hide.peek), sink: cover.inside ? cover.hide.k * (1 - cover.hide.peek * 0.55) * 95 * L.u : 0, clipY: cover.inside && L.spots.bed ? L.spots.bed.y + 24 * L.u : null });
      g.restore();
    }

    // ---- words on top: the notice board and speech ----
    let tg = g;
    if (fx && ui && settings.pet.world !== 'room') {
      if (ui.width !== canvas.width || ui.height !== canvas.height) {
        ui.width = canvas.width;
        ui.height = canvas.height;
      }
      tg = ui.getContext('2d');
      tg.setTransform(1, 0, 0, 1, 0, 0);
      tg.clearRect(0, 0, ui.width, ui.height);
      tg.setTransform(dpr, 0, 0, dpr, 0, 0);
      ui.style.display = '';
    } else if (ui) ui.style.display = 'none';
    const ds = env.dayStatus;
    const u = settings.units;
    const info = {
      heart: TIER_COLOR[care.tier] || '#4fe0a6',
      weatherNow: weather.data ? `${settings.weather.place ? `${settings.weather.place.split(',')[0]}: ` : ''}${nowLine(weather.data, u)}` : '',
      weatherNext: weather.data ? outlookLine(weather.data, date, settings) : '',
      today: ds.state === 'during' ? `${ds.current.label}: ${fmtDuration(ds.left)} left` : ds.state === 'after' ? 'Done for today' : ds.state === 'before' ? `Starts at ${fmtMins(ds.dayStart, settings.clock24)}` : 'Day off',
      next: env.companion.next ? `${fmtMins(minsOf(env.companion.next.at), settings.clock24)}  ${env.companion.next.line.split(/[.!]/)[0]}` : '',
    };
    if (!clean) peek.board = noticeBoard(tg, L.board.x, L.board.y, L.board.w, env, info, world.boardStyle);

    // ---- the weather peek ----
    const news = brain.weatherNews;
    if (news && news.at !== peek.news) {
      peek.news = news.at;
      peek.until = Date.now() + 25e3;
    }
    if (brain.peekReq !== peek.req) {
      peek.req = brain.peekReq;
      peek.pinned = !(peek.pinned || peek.open > 0.5);
      if (!peek.pinned) peek.until = 0;
    }
    if (forcePeek) peek.pinned = true;
    if (clean) peek.until = 0;
    const want = peek.pinned || Date.now() < peek.until ? 1 : 0;
    peek.open = clamp(peek.open + (want ? dt / 0.45 : -dt / 0.3), 0, 1);
    peek.rect = weather.data ? weatherPanel(tg, L.board.x + L.board.w + 24 * L.u, L.board.y, 540 * L.u, env, weather.data, brain.tells, peek.open, tg !== g ? { img: canvas, scale: dpr } : null) : null;

    // ---- speech, at a readable size ----
    const headY = D.y + (speech.headY - 574) * S;
    if (!clean) speechBubble(tg, speech.text, D.x, headY, speech.alpha, L.u * 1.1, W);
    if (!clean && walker.here && care.water && !speech.alpha) speechBubble(tg, 'Water time! Click me when you’ve had a sip', D.x, headY, 1, L.u * 1.1, W);
    if (fx) {
      const water = settings.pet.world !== 'room' && L.o;
      fx.canvas.style.display = water ? '' : 'none';
      if (water) {
        if (fx.canvas.width !== canvas.width || fx.canvas.height !== canvas.height) {
          fx.canvas.width = canvas.width;
          fx.canvas.height = canvas.height;
        }
        fx.draw(canvas, { t, dark: L.o.dark, surf: L.surfaceY / L.H, floorY: L.floorY / L.H, storm: L.gloom ?? (L.o.kind === 'storm' ? 1 : 0), ...(L.light ? { sunX: L.light.sunX, moon: L.light.moon, sunCol: L.light.sunCol } : {}) });
      }
    }
  }

  function minsOf(ms) {
    const d = new Date(ms);
    return d.getHours() * 60 + d.getMinutes();
  }

  // ---- touch: you can reach into his world ----
  // Behind the desktop icons the page never gets the mouse, so the app watches it and
  // sends it over the hub (in physical pixels); in a window or a browser the page's own
  // pointer events do the same job.
  const inside = (b, x, y) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  function tap(x, y) {
    // the board: its water row logs a glass, the rest opens the weather peek
    if (inside(peek.board, x, y)) {
      if (y < peek.board.y + peek.board.h * 0.36) brain.command('water');
      else {
        peek.pinned = !(peek.pinned || peek.open > 0.5);
        if (!peek.pinned) peek.until = 0;
      }
      return;
    }
    if (peek.open > 0.5) {
      if (!inside(peek.rect, x, y)) {
        peek.pinned = false;
        peek.until = 0;
      }
      return;
    }
    if (!L) return;
    if (walker.hits(x, y, L)) {
      // a poke: water if it's due, else a giggle
      if (brain.lastCare && brain.lastCare.water) brain.command('water');
      else {
        pet.act(Math.random() < 0.5 ? 'wink' : 'surprise');
        brain.command('poke');
      }
      walker.kick(1.4);
      return;
    }
    const w = worldOf(getSettings().pet.world);
    const what = w.touch ? w.touch(x, y, L) : null;
    if (what === 'pipe') {
      // the pipe is his doorbell: knock and he comes down it
      if (brain.where !== 'desk' || !walker.here) brain.command('call');
      else {
        pet.act('wave');
        pet.say(['I’m right here!', 'Hi! I’m home', 'Knock knock!'][Math.floor(Math.random() * 3)], 2.2);
      }
      return;
    }
    if (what) {
      // he looks over at what you touched
      Object.assign(look, { x, y, until: t + 1.6 });
      if (what === 'clam' && Math.random() < 0.4) pet.say(['My bed!', 'Comfy in there', 'Hey, that’s my clam!'][Math.floor(Math.random() * 3)], 2.2);
      if (what === 'fish' && Math.random() < 0.3) pet.act('surprise');
    }
  }
  function pointer(kind, x, y) {
    if (kind === 'leave') {
      mouse.in = false;
      if (walker.held) {
        walker.release();
        drip.thrown = true;
      }
      mouse.down = false;
      return;
    }
    if (!mouse.in && L && Math.hypot(x - walker.D.x, y - walker.D.y) < 600 * L.u && walker.here && mouse.awayT > 20) pet.act('wave');
    mouse.in = true;
    if (Math.hypot(x - mouse.x, y - mouse.y) > 2) mouse.movedAt = t;
    mouse.x = x;
    mouse.y = y;
    if (kind === 'down') {
      Object.assign(mouse, { down: true, sx: x, sy: y, downT: t, onDrip: !!L && walker.hits(x, y, L), grabbed: false });
    } else if (kind === 'move') {
      if (mouse.down && mouse.onDrip && !mouse.grabbed && Math.hypot(x - mouse.sx, y - mouse.sy) > 8) {
        mouse.grabbed = walker.grab(mouse.sx, mouse.sy);
        if (mouse.grabbed) {
          pet.act('surprise');
          pet.say(['Whoa!', 'Wheee!', 'Hey! Put me down!', 'Up we go!'][Math.floor(Math.random() * 4)], 2);
        }
      }
      if (walker.held) walker.drag(x, y);
    } else if (kind === 'up') {
      if (walker.held) {
        walker.release();
        drip.thrown = true;
      } else if (mouse.down && Math.hypot(x - mouse.sx, y - mouse.sy) < 10) tap(x, y);
      mouse.down = false;
      mouse.grabbed = false;
    }
  }
  if (hub) {
    hub.on('mouse', (m) => {
      const k = window.devicePixelRatio || 1;
      pointer(m.k, m.x / k, m.y / k);
    });
  }
  const local = (kind) => (e) => {
    const r = canvas.getBoundingClientRect();
    pointer(kind, e.clientX - r.left, e.clientY - r.top);
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    local('down')(e);
  });
  canvas.addEventListener('pointermove', local('move'));
  canvas.addEventListener('pointerup', local('up'));
  canvas.addEventListener('pointerleave', () => pointer('leave', 0, 0));
  setInterval(() => {
    mouse.awayT = mouse.in ? 0 : mouse.awayT + 1;
  }, 1000);

  let lastFrame = 0;
  const fps = () => clamp(Number(getSettings().pet.deskFps) || 30, 10, 60);
  let acc = 0;
  let prev = performance.now();
  function raf(now) {
    acc += now - prev;
    prev = now;
    if (acc >= 1000 / fps() - 2) {
      acc = 0;
      frame(now);
      lastFrame = performance.now();
    }
    requestAnimationFrame(raf);
  }
  if (!still) requestAnimationFrame(raf);
  // Keep living if the window is hidden and animation frames stop (the brain must run).
  if (!still) setInterval(() => {
    if (performance.now() - lastFrame > 900) {
      frame(performance.now());
      lastFrame = performance.now();
    }
  }, 500);

  // previews: step time by hand, frame by frame
  let fakeNow = performance.now();
  const advance = (secs, fps = 30) => {
    for (let i = 0; i < Math.round(secs * fps); i++) {
      fakeNow += 1000 / fps;
      frame(fakeNow);
    }
  };
  /** Test panel actions: make him (or his world) do something now. */
  const test = (what) => {
    const L0 = L;
    if (what === 'desk') brain.command('call');
    else if (what === 'cooler') brain.command('home');
    else if (what === 'water') brain.command('water');
    else if (['wave', 'dance', 'flinch', 'surprise', 'yawn', 'shiver', 'look', 'wink'].includes(what)) pet.act(what);
    else if (what.startsWith('adv:')) adv.start(what.slice(4), t);
    else if (['chest', 'vent', 'castle', 'wreck', 'cave', 'arch'].includes(what) || /^w\d$/.test(what)) Object.assign(wander, { spot: what, played: false, until: t + 25 });
    else if (L0) {
      const w = worldOf(getSettings().pet.world);
      if (w.spawn) w.spawn(what, L0);
    }
  };
  return { brain, advance, pet, pointer, wander, adv, test, get world() { return worldOf(getSettings().pet.world); }, walker, shelter };
}
