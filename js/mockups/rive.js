// Test bench for a Rive Drip: checks the file against the contract in js/faces/rive-drip.js
// and lets you poke every input.
import { loadRiveDrip, MOODS, DOINGS, HATS, TRIGGERS } from '../faces/rive-drip.js';

const $ = (id) => document.getElementById(id);
const fill = (id, list) => ($(id).innerHTML = list.map((v) => `<option>${v}</option>`).join(''));
fill('mood', MOODS);
fill('doing', DOINGS);
fill('hat', HATS);
$('trig').innerHTML = TRIGGERS.map((t) => `<button data-t="${t}">${t}</button>`).join('');
let drip = null;

async function load(src) {
  if (drip) drip.destroy();
  $('stage').innerHTML = '';
  drip = await loadRiveDrip(src, { scale: 2 });
  if (!drip) {
    $('status').textContent = `No Rive Drip at ${src}.\nThe app keeps using the code Drip.`;
    return;
  }
  $('stage').appendChild(drip.canvas);
  $('status').textContent = `Loaded. Inputs: ${drip.inputs.join(', ')}\n` + (drip.missing.length ? `Missing from the contract: ${drip.missing.join(', ')}` : 'Every input in the contract is there.');
}
function push() {
  if (!drip) return;
  drip.update({ mood: $('mood').value, doing: $('doing').value, hat: $('hat').value, look: [+$('lx').value, +$('ly').value], bop: +$('bop').value, talk: $('talk').checked });
}
document.querySelectorAll('select,input').forEach((el) => el.addEventListener('input', push));
$('trig').addEventListener('click', (e) => e.target.dataset.t && drip && drip.fire(e.target.dataset.t));
document.body.addEventListener('dragover', (e) => e.preventDefault());
document.body.addEventListener('drop', (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (f) load(URL.createObjectURL(f)).then(push);
});
const q = new URLSearchParams(location.search);
load(q.get('src') || 'assets/drip.riv').then(push);
window.__bench = { get drip() { return drip; } };
