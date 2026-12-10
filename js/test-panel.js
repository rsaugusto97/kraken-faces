// The test panel (test.html, from the tray's "Test Drip..."): sends `test` messages over
// the hub to the desktop page, which pretends the weather, time or season, or makes Drip
// (or his world) do something now.

import { connectHub } from './hub.js';
import { WX_PRESETS } from './reefstate.js';

const hub = connectHub();
const status = document.getElementById('status');
const send = (m) => {
  hub.send({ t: 'test', ...m });
  status.textContent = hub.connected ? 'Sent.' : 'Not connected to Drip (is the app running?)';
};
const buttons = (id, items, fn) => {
  const box = document.getElementById(id);
  for (const [label, value] of items) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => {
      fn(value, b);
      if (box.dataset.pick) {
        for (const o of box.children) o.classList.remove('on');
        b.classList.add('on');
      }
    };
    box.append(b);
  }
  return box;
};
const nice = (k) => ({ heavyrain: 'Heavy rain', extremecold: 'Extreme cold', nightclear: 'Clear night', nightrain: 'Night rain', nightsnow: 'Night snow', uv: 'High UV' }[k] || k[0].toUpperCase() + k.slice(1));

buttons('wx', Object.keys(WX_PRESETS).map((k) => [nice(k), k]), (wx) => send({ wx })).dataset.pick = '1';

const time = document.getElementById('time');
const tlabel = document.getElementById('tlabel');
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
time.oninput = () => (tlabel.textContent = hhmm(+time.value));
time.onchange = () => send({ at: hhmm(+time.value) });
buttons('times', [['Dawn', '07:30'], ['Noon', '12:00'], ['Sunset', '16:30'], ['Night', '22:00'], ['Bedtime', '23:30']], (at) => {
  time.value = +at.slice(0, 2) * 60 + +at.slice(3);
  tlabel.textContent = at;
  send({ at });
});
buttons('season', [['Spring', 'spring'], ['Summer', 'summer'], ['Autumn', 'autumn'], ['Winter', 'winter'], ['By the calendar', null]], (season) => send({ season })).dataset.pick = '1';
buttons('drip', [['Come to the desktop', 'desk'], ['Go to the cooler', 'cooler'], ['I drank water', 'water'], ['Wave', 'wave'], ['Dance', 'dance'], ['Startle', 'flinch'], ['Yawn', 'yawn'], ['Shiver', 'shiver'], ['Wink', 'wink']], (drip) => send({ drip }));
buttons('play', [['Shipwreck', 'wreck'], ['Cave', 'cave'], ['Coral arch', 'arch'], ['Treasure chest', 'chest'], ['Bubble vent', 'vent'], ['Sandcastle', 'castle'], ['Wander', 'w2']], (drip) => send({ drip }));
buttons('adv', [['Explore the wreck', 'adv:wreck'], ['Crystal cave', 'adv:cave'], ['Call the fish', 'adv:fishies'], ['Bubble rides', 'adv:bubbles'], ['Build the castle', 'adv:castle'], ['Tour the reef', 'adv:tour']], (drip) => send({ drip }));
buttons('visit', [['Octopus', 'octopus'], ['Moray eel', 'eel'], ['Ray', 'ray'], ['Turtle', 'turtle'], ['Crab', 'crab'], ['Jellyfish', 'jelly'], ['Toy boat', 'boat'], ['Rubber duck', 'duck'], ['Swim ring', 'ring'], ['Beach ball', 'ball'], ['Flip-flop', 'sandal']], (drip) => send({ drip }));
document.getElementById('reset').onclick = () => {
  send({ reset: true });
  for (const b of document.querySelectorAll('button.on')) b.classList.remove('on');
};
