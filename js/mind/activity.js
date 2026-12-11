// What you're doing on the PC, worked out from what the app senses: the program in front,
// its window title (looked at, never kept), calls, music, idle time, full-screen and load.
//
// Activities ("kinds"):
//   code     programming (editors, terminals, GitHub, docs sites)
//   write    writing (Word, Docs, Notion, Obsidian…)
//   design   making things (Figma, Photoshop, Blender, Premiere, DAWs…)
//   work     office and admin (spreadsheets, slides, mail, calendars, AI chat)
//   read     reading (PDFs, e-books, articles)
//   chat     messaging (Discord, Slack, WhatsApp… not in a call)
//   call     in a call (microphone in use; `cam` true when the camera is on too)
//   game     playing (known games and launchers, or an unknown full-screen app working the GPU)
//   watch    videos and streams (YouTube, Netflix, Twitch, VLC…)
//   browse   the web, nothing more specific
//   files    Explorer, settings and other housekeeping
//   idle     at the PC but not touching it (1.5+ min)
//   away     gone (3+ min, or locked)
//
// Music isn't an activity of its own: it plays alongside, so it's reported as `music`.
// You can relabel any program; your label wins over everything here except calls.

export const KINDS = ['code', 'write', 'design', 'work', 'read', 'chat', 'call', 'game', 'watch', 'browse', 'files', 'idle', 'away'];

/** Kinds that count as heads-down work (focus sessions, break reminders). */
export const FOCUS_KINDS = new Set(['code', 'write', 'design', 'work', 'read']);
/** Kinds where Drip keeps quiet and help waits. */
export const QUIET_KINDS = new Set(['call', 'game', 'watch']);

export const LABELS = {
  code: 'Coding',
  write: 'Writing',
  design: 'Creating',
  work: 'Working',
  read: 'Reading',
  chat: 'Chatting',
  call: 'In a call',
  game: 'Gaming',
  watch: 'Watching',
  browse: 'Browsing',
  files: 'Tidying up',
  idle: 'Taking a breather',
  away: 'Away',
};

// Programs by .exe name (lowercase). A name ending in * matches by prefix.
const APPS = {
  code: [
    'code.exe', 'code - insiders.exe', 'cursor.exe', 'windsurf.exe', 'zed.exe', 'devenv.exe', 'rider64.exe', 'idea64.exe',
    'pycharm64.exe', 'webstorm64.exe', 'clion64.exe', 'goland64.exe', 'rustrover64.exe', 'phpstorm64.exe', 'datagrip64.exe',
    'studio64.exe', 'sublime_text.exe', 'notepad++.exe', 'nvim-qt.exe', 'neovide.exe', 'gvim.exe', 'emacs.exe',
    'windowsterminal.exe', 'wt.exe', 'cmd.exe', 'powershell.exe', 'pwsh.exe', 'alacritty.exe', 'wezterm-gui.exe',
    'mintty.exe', 'conemu64.exe', 'githubdesktop.exe', 'gitkraken.exe', 'sourcetree.exe', 'fork.exe', 'postman.exe',
    'insomnia.exe', 'dbeaver.exe', 'ssms.exe', 'docker desktop.exe', 'unity.exe', 'unityhub.exe', 'godot*', 'ue4editor.exe',
    'unrealeditor.exe', 'arduino ide.exe', 'claude.exe',
  ],
  write: ['winword.exe', 'notion.exe', 'obsidian.exe', 'typora.exe', 'scrivener.exe', 'notepad.exe', 'wordpad.exe', 'joplin.exe', 'logseq.exe', 'onenote.exe', 'evernote.exe', 'craft.exe'],
  design: [
    'figma.exe', 'photoshop.exe', 'illustrator.exe', 'afterfx.exe', 'adobe premiere pro.exe', 'indesign.exe', 'lightroom.exe',
    'blender.exe', 'krita.exe', 'clipstudiopaint.exe', 'gimp*', 'inkscape.exe', 'affinity*', 'davinci resolve.exe', 'resolve.exe',
    'fl64.exe', 'fl.exe', 'ableton live*', 'reaper.exe', 'studio one.exe', 'cubase*', 'bitwig studio.exe', 'audacity.exe',
    'obs64.exe', 'maya.exe', '3dsmax.exe', 'zbrush.exe', 'substance*', 'houdini*', 'fusion360.exe', 'sketchup.exe',
    'paint.net.exe', 'paintdotnet.exe', 'mspaint.exe', 'aseprite.exe', 'canva.exe', 'capcut.exe',
  ],
  work: [
    'excel.exe', 'powerpnt.exe', 'outlook.exe', 'olk.exe', 'hxoutlook.exe', 'thunderbird.exe', 'mailspring.exe', 'msaccess.exe',
    'mspub.exe', 'onenotem.exe', 'quickbooks*', 'chatgpt.exe', 'todoist.exe', 'ticktick.exe', 'linear.exe', 'clickup.exe', 'trello.exe',
    'asana.exe', 'monday.exe', 'calendar.exe',
  ],
  read: ['acrord32.exe', 'acrobat.exe', 'sumatrapdf.exe', 'foxitpdfreader.exe', 'kindle.exe', 'calibre.exe', 'pdfxedit.exe', 'okular.exe'],
  chat: [
    'discord.exe', 'slack.exe', 'telegram.exe', 'whatsapp.exe', 'signal.exe', 'element.exe', 'teams.exe', 'ms-teams.exe',
    'messenger.exe', 'skype.exe', 'zoom.exe', 'webex*', 'guilded.exe', 'beeper.exe',
  ],
  game: [
    'steam.exe', 'steamwebhelper.exe', 'epicgameslauncher.exe', 'battle.net.exe', 'galaxyclient.exe', 'eadesktop.exe', 'origin.exe',
    'upc.exe', 'ubisoftconnect.exe', 'riotclientservices.exe', 'riotclientux.exe', 'leagueclient.exe', 'league of legends.exe',
    'valorant*', 'cs2.exe', 'csgo.exe', 'dota2.exe', 'fortniteclient*', 'minecraft*', 'javaw.exe', 'robloxplayerbeta.exe',
    'overwatch.exe', 'r5apex*', 'cod.exe', 'destiny2.exe', 'eldenring.exe', 'bg3*', 'cyberpunk2077.exe', 'witcher3.exe',
    'gta5.exe', 'gtav.exe', 'rdr2.exe', 'factorio.exe', 'stardew valley.exe', 'terraria.exe', 'hades*', 'rocketleague.exe',
    'helldivers2.exe', 'palworld*', 'starfield.exe', 'baldur*', 'rustclient.exe', 'eft*', 'escapefromtarkov.exe', 'deadlock.exe',
    'marvel*', 'xboxpcapp.exe', 'gamingservices*', 'playnite*', 'retroarch.exe', 'dolphin.exe', 'yuzu.exe', 'ryujinx.exe',
    'pcsx2*', 'rpcs3.exe', 'cemu.exe', 'osu!.exe', 'pathofexile*', 'wow.exe', 'ffxiv_dx11.exe', 'genshinimpact.exe', 'starrail.exe',
  ],
  watch: ['vlc.exe', 'mpc-hc64.exe', 'mpc-be64.exe', 'potplayermini64.exe', 'mpv.exe', 'netflix.exe', 'disneyplus.exe', 'primevideo.exe', 'plex.exe', 'jellyfin*', 'stremio.exe', 'kodi.exe', 'video.ui.exe', 'microsoft.media.player.exe'],
  music: ['spotify.exe', 'applemusic.exe', 'itunes.exe', 'tidal.exe', 'deezer.exe', 'foobar2000.exe', 'musicbee.exe', 'winamp.exe', 'aimp.exe', 'youtube music.exe'],
  files: ['explorer.exe', 'systemsettings.exe', 'taskmgr.exe', 'control.exe', 'mmc.exe', 'regedit.exe', 'nzxt cam.exe', 'l-connect 3.exe', 'drip.exe', 'applicationframehost.exe', '7zfm.exe', 'winrar.exe', 'everything.exe'],
  browser: ['chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'opera.exe', 'opera_gx.exe', 'vivaldi.exe', 'arc.exe', 'zen.exe', 'librewolf.exe', 'waterfox.exe', 'thorium.exe', 'floorp.exe'],
};

// In a browser the tab decides. Matched against the window title, lowercased, which is
// "<page title> - <site?> - <browser>". Most specific first.
const SITES = [
  ['call', /\b(meet\.google|google meet|zoom meeting|teams meeting|whereby|jitsi)\b/],
  ['watch', /\b(youtube|netflix|twitch|prime video|disney\+|crave|hulu|max\b|hbo|crunchyroll|plex|vimeo|apple tv|paramount\+|tubi|kick)\b/],
  ['code', /\b(github|gitlab|bitbucket|stack overflow|stackoverflow|mdn web docs|codepen|codesandbox|replit|vercel|netlify|localhost|127\.0\.0\.1|docs\.rs|crates\.io|npm|pypi|rust-lang|developer\.|api reference|leetcode|claude code)\b/],
  ['write', /\b(google docs|docs\.google|notion|medium|substack|wordpress|overleaf|dropbox paper|hackmd|word online)\b/],
  ['design', /\b(figma|canva|photopea|excalidraw|miro|dribbble|behance|tldraw|spline)\b/],
  ['work', /\b(gmail|outlook|inbox|google sheets|sheets\.google|google slides|calendar|jira|confluence|linear|asana|trello|clickup|monday\.com|airtable|salesforce|hubspot|quickbooks|chatgpt|claude|gemini|perplexity|copilot|office)\b/],
  ['chat', /\b(discord|slack|whatsapp|messenger|telegram|teams|instagram|x\.com|twitter|reddit|facebook|bluesky|threads)\b/],
  ['read', /\b(wikipedia|\.pdf|kindle|goodreads|arxiv|news|the verge|ars technica|bbc|cbc|nytimes|guardian)\b/],
  ['game', /\b(steam community|itch\.io|chess\.com|lichess|geoguessr|poki|crazygames)\b/],
  ['music', /\b(spotify|soundcloud|youtube music|bandcamp|apple music|tidal)\b/],
];

const lists = {};
for (const [kind, names] of Object.entries(APPS)) {
  lists[kind] = { exact: new Set(names.filter((n) => !n.endsWith('*'))), prefix: names.filter((n) => n.endsWith('*')).map((n) => n.slice(0, -1)) };
}
const inList = (kind, exe) => lists[kind].exact.has(exe) || lists[kind].prefix.some((p) => exe.startsWith(p));

/** The built-in kind for a program, or null if it's not one we know. */
export function appKind(exe) {
  if (!exe) return null;
  for (const kind of Object.keys(lists)) if (inList(kind, exe)) return kind;
  return null;
}

/** A friendly name for a program: "code.exe" -> "Code", "adobe premiere pro.exe" -> "Adobe Premiere Pro". */
export function appName(exe) {
  const known = {
    'code.exe': 'VS Code', 'windowsterminal.exe': 'Terminal', 'winword.exe': 'Word', 'excel.exe': 'Excel', 'powerpnt.exe': 'PowerPoint',
    'msedge.exe': 'Edge', 'chrome.exe': 'Chrome', 'firefox.exe': 'Firefox', 'olk.exe': 'Outlook', 'devenv.exe': 'Visual Studio',
    'cs2.exe': 'Counter-Strike 2', 'r5apex.exe': 'Apex Legends', 'gta5.exe': 'GTA V', 'rdr2.exe': 'Red Dead 2', 'javaw.exe': 'Minecraft',
    'fl64.exe': 'FL Studio', 'obs64.exe': 'OBS', 'acrord32.exe': 'Acrobat', 'explorer.exe': 'File Explorer', 'ms-teams.exe': 'Teams',
    'robloxplayerbeta.exe': 'Roblox', 'leagueclient.exe': 'League', 'league of legends.exe': 'League', 'eldenring.exe': 'Elden Ring',
  };
  if (known[exe]) return known[exe];
  const base = String(exe || '').replace(/\.exe$/, '').replace(/[_-]+/g, ' ').replace(/(64|32)$/, '').trim();
  return base.replace(/\b\w/g, (c) => c.toUpperCase()) || 'something';
}

/** The browser tab's kind from a window title (the title is only looked at, never kept). */
export function siteKind(title) {
  const t = String(title || '').toLowerCase();
  for (const [kind, re] of SITES) if (re.test(t)) return kind;
  return null;
}

// Programs that keep the microphone or camera open all day.
const ALWAYS_ON = ['nvidia broadcast', 'nvidia rtx voice', 'voicemeeter', 'vbvoicemeeter', 'steelseriessonar', 'steelseriesgg', 'krisp',
  'elgato', 'camohelper', 'obs64.exe', 'obs', 'wave link', 'wavelink', 'microsoft.windows.cortana', 'microsoft.549981c3f5f10', 'voiceaccess',
  'nahimic', 'razer', 'logi', 'ghub', 'icue', 'drip.exe', 'nzxt cam'];
function users(v) {
  const list = Array.isArray(v) ? v : v ? [v] : [];
  return list.filter((a) => !ALWAYS_ON.some((x) => String(a).toLowerCase().startsWith(x))).length ? list : null;
}

/**
 * Classify one reading. `sys` is the app's message, `media` the latest now-playing,
 * `labels` the user's own { exe: kind }. Returns the raw kind for this second.
 */
export function classify(sys, media, labels = {}) {
  if (!sys) return { kind: 'idle', app: '' };
  const app = sys.app || '';
  const idle = sys.idle || 0;
  if (sys.state === 'away') return { kind: 'away', app };
  // Calls win over everything: the microphone is in use by something other than a game's voice chat
  // while you're in it (a game with party chat stays a game). Apps that hold the microphone all
  // the time (noise filters, mixers, voice assistants) don't count.
  const mic = users(sys.mic);
  const cam = users(sys.cam);
  const label = labels[app];
  let kind = label || null;
  let site = null;
  if (!kind) {
    const k = appKind(app);
    if (k === 'browser') {
      site = siteKind(sys.title);
      kind = site === 'music' ? 'browse' : site || 'browse';
    } else if (k === 'music') kind = 'files'; // the music app itself in front: fiddling with the playlist
    else kind = k;
  }
  // A program we don't know: full screen and working the graphics card is a game;
  // full screen otherwise is probably a video.
  const full = sys.state === 'fullscreen';
  if (!kind) kind = full && (sys.gpu || 0) >= 25 ? 'game' : full ? 'watch' : sys.desktop ? 'files' : 'browse';
  if (!label && full && kind !== 'game' && kind !== 'watch' && (sys.gpu || 0) >= 45) kind = 'game';
  if ((mic || cam) && kind !== 'game') kind = 'call';
  else if (mic && kind === 'game') kind = 'game'; // party chat
  // Not touching it. Watching and calls are hands-off, so they don't count as idle.
  if (kind !== 'watch' && kind !== 'call' && kind !== 'game') {
    if (idle >= 180) kind = 'away';
    else if (idle >= 90) kind = 'idle';
  } else if (idle >= 20 * 60) kind = 'away'; // fell asleep in front of the film
  const music = !!(media && media.playing && kind !== 'watch' && kind !== 'call');
  return { kind, app, site, cam: !!cam, music, full };
}

/**
 * Smooths the second-by-second guesses into what you're actually doing: a quick alt-tab
 * doesn't change it, calls and stepping away do straight away. Also tracks focus sessions.
 */
export function createActivity({ labels = () => ({}) } = {}) {
  const SETTLE = 20; // seconds a new kind must hold before it counts
  const INSTANT = new Set(['call', 'away']);
  const FOCUS_GAP = 5 * 60; // focus survives a pause this long

  let cur = { kind: 'idle', since: 0, app: '' };
  let cand = null; // { kind, since, app }
  let focus = null; // { since, last, switches, kinds:{} }
  let lastFocus = null;
  let prevApp = '';
  let switches = []; // times of app changes, for "busyness"
  const activeTail = []; // last 60 s: touched (idle < 5)

  const api = {
    get now() {
      return cur;
    },
    get focus() {
      return focus;
    },
    /** The focus session that just ended (once), for "nice long stretch!" moments. */
    takeEndedFocus() {
      const f = lastFocus;
      lastFocus = null;
      return f;
    },
    /** Feed one reading. `t` is seconds (any clock). Returns { kind, changed, from }. */
    feed(sys, media, t) {
      const raw = classify(sys, media, labels());
      // busyness: app switches in the last 5 minutes, touch in the last minute
      if (raw.app && raw.app !== prevApp) {
        switches.push(t);
        prevApp = raw.app;
      }
      switches = switches.filter((x) => t - x < 300);
      activeTail.push((sys && sys.idle < 5) ? 1 : 0);
      if (activeTail.length > 60) activeTail.shift();

      let changed = false;
      const from = cur.kind;
      if (raw.kind === cur.kind) {
        cand = null;
        cur.app = raw.app || cur.app;
      } else if (INSTANT.has(raw.kind) || cur.kind === 'away' || cur.kind === 'idle') {
        // joining a call, stepping away, or coming back to the keyboard: right away
        cur = { kind: raw.kind, since: t, app: raw.app };
        cand = null;
        changed = true;
      } else if (!cand || cand.kind !== raw.kind) {
        cand = { kind: raw.kind, since: t, app: raw.app };
      } else if (t - cand.since >= (cur.kind === 'call' ? 8 : SETTLE)) {
        cur = { kind: cand.kind, since: cand.since, app: cand.app };
        cand = null;
        changed = true;
      }
      cur.cam = raw.cam;
      cur.music = raw.music;
      cur.full = raw.full;

      // focus sessions: heads-down work, allowing short detours and pauses
      const working = FOCUS_KINDS.has(cur.kind);
      if (working) {
        if (!focus) focus = { since: t, last: t, switches: 0, kinds: {} };
        if (changed && FOCUS_KINDS.has(from)) focus.switches++;
        focus.last = t;
        focus.kinds[cur.kind] = (focus.kinds[cur.kind] || 0) + 1;
      } else if (focus && (t - focus.last > FOCUS_GAP || cur.kind === 'away' || cur.kind === 'game' || cur.kind === 'watch')) {
        const mins = (focus.last - focus.since) / 60;
        const top = Object.entries(focus.kinds).sort((a, b) => b[1] - a[1])[0];
        if (mins >= 10) lastFocus = { mins, kind: top ? top[0] : 'work', switches: focus.switches, endedAt: t };
        focus = null;
      }
      return { kind: cur.kind, changed, from };
    },
    /** Minutes in the current focus session (0 if none). */
    focusMins(t) {
      return focus ? (Math.min(t, focus.last + FOCUS_GAP) - focus.since) / 60 : 0;
    },
    /** 0..1: how hands-on you are this minute. */
    get touch() {
      return activeTail.length ? activeTail.reduce((a, b) => a + b, 0) / activeTail.length : 0;
    },
    /** App switches in the last 5 minutes (lots = scattered, few = locked in). */
    get switchRate() {
      return switches.length;
    },
    /** In flow: 25+ minutes of focus, hands busy, not hopping around. */
    inFlow(t) {
      return api.focusMins(t) >= 25 && api.touch > 0.5 && switches.length <= 6;
    },
  };
  return api;
}
