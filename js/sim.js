// sim.html: the cooler and the desktop side by side, joined by an in-page hub, with
// pretend sensors. For previews and the Playwright checks (no Drip app needed).
// ?at=14:30 pretends it's that time; ?sky=rain pretends the weather.

window.__dripBus = new EventTarget();

const { loadSettings, saveSettings } = await import('./settings.js');
const { connectHub } = await import('./hub.js');
const { createEngine } = await import('./engine.js');
const { startDesk } = await import('./desk.js');
const { startDemo } = await import('./monitor.js');
const { useFakeWeather } = await import('./weather.js');

const q = new URLSearchParams(location.search);
let offset = 0;
const at = (q.get('at') || '').match(/^(\d{1,2}):(\d{2})$/);
if (at) {
  const d = new Date();
  d.setHours(+at[1], +at[2], 0, 0);
  offset = d.getTime() - Date.now();
}
if (q.get('sky')) useFakeWeather(q.get('sky'), q.get('sky') === 'snow' ? -3 : 14);

let settings = loadSettings();
settings.face = 'pet';
settings.rotate = false;
const $ = (id) => document.getElementById(id);
$('world').value = settings.pet.world;
$('home').value = settings.pet.home;
const change = () => {
  settings = { ...settings, pet: { ...settings.pet, world: $('world').value, home: $('home').value } };
  saveSettings(settings);
};
$('world').onchange = change;
$('home').onchange = change;

// The cooler can be "unplugged": its messages stop reaching the brain.
const bus = window.__dripBus;
const realDispatch = bus.dispatchEvent.bind(bus);
bus.dispatchEvent = (e) => {
  if (!$('coolerOn').checked && e.msg && e.msg.t === 'mon') return true;
  return realDispatch(e);
};
$('coolerOn').onchange = () => $('coolerWrap').classList.toggle('off', !$('coolerOn').checked);

startDemo();
const coolerHub = connectHub();
createEngine($('cooler'), { getSettings: () => settings, hub: coolerHub, timeOffset: () => offset });

// The app: sensors once a second, and the tray's commands.
const appHub = connectHub();
setInterval(() => {
  appHub.send({ t: 'sys', idle: Number($('idle').value), state: $('state').value, desktop: $('desktop').checked, cpu: 20, ram: 45 });
}, 1000);
$('water').onclick = () => appHub.send({ t: 'do', what: 'water' });
$('call').onclick = () => appHub.send({ t: 'do', what: 'call' });
$('back').onclick = () => appHub.send({ t: 'do', what: 'home' });

const deskCanvas = $('desk');
const size = () => {
  const r = deskCanvas.getBoundingClientRect();
  return { W: Math.max(320, r.width), H: Math.max(180, r.height), dpr: Math.min(2, window.devicePixelRatio || 1) };
};
const { brain } = startDesk(deskCanvas, { hub: connectHub(), getSettings: () => settings, applySettings: () => {}, size, timeOffset: () => offset });
window.__drip = { brain };

setInterval(() => {
  const a = brain.activity;
  $('status').textContent = `Drip is on the ${brain.where === 'desk' ? 'desktop' : 'cooler'}${brain.where === 'desk' && a ? `: ${a.text.toLowerCase()}` : ''}.`;
}, 500);
