// Drip's outings on the desktop. When you're looking at the desktop (nothing else in front),
// he doesn't just pop to a spot for a few seconds: he goes on a little adventure of one to
// four minutes, a script of steps that ties the reef together. While you're busy in an app
// he keeps to short wanders and shows what you're doing instead.
//
// A step is one of:
//   { go: spot }                 walk to a spot and arrive
//   { visit: 'wreck'|'cave'|'arch', stay }   swim inside (or through) and come back out
//   { ride: true }               ride the vent's bubble column
//   { act, say, wait }           a gesture and/or a line, then a pause
//   { play: 'chest'|'castle' }   the playground's own reaction (sparkles, a castle level)
//   { fish: secs }               call the school over to him
//   { find: true }               he finds something to keep (added to his collection)
//   { wait: secs }

const pick = (a) => a[Math.floor(Math.random() * a.length)];

const FINDS = ['a pearl', 'a gold coin', 'a sea glass marble', 'a tiny key', 'a spiral shell', 'a blue button', 'a lucky starfish', 'a ship in a bottle', 'a brass compass', 'a shark tooth'];

export const ADVENTURES = {
  wreck: () => [
    { go: 'wreck', say: pick(["Let's explore the ship!", 'Ahoy!', 'Treasure time!']) },
    { act: 'look', wait: 2 },
    { visit: 'wreck', stay: 18 + Math.random() * 12 },
    { find: true },
    { act: 'dance', wait: 3 },
    { go: 'chest' },
    { play: 'chest', wait: 3 },
    { go: 'bed', say: 'Adding it to my collection!', wait: 3 },
  ],
  cave: () => [
    { go: 'cave', say: pick(['Ooh, the crystal cave…', 'Adventure!']) },
    { act: 'look', wait: 2.5 },
    { visit: 'cave', stay: 20 + Math.random() * 15 },
    { say: pick(['The crystals glow in there!', 'So sparkly inside!', 'I heard something…']), wait: 3 },
    Math.random() < 0.4 ? { find: true } : { wait: 1 },
    { go: 'w2', act: 'wave', wait: 3 },
  ],
  fishies: () => [
    { go: 'middle', say: 'Here, fishies!' },
    { fish: 30, act: 'wave', wait: 4 },
    { act: 'dance', wait: 5 },
    { say: pick(['They tickle!', 'Hehe, so many!', 'Swim with me!']), wait: 6 },
    { act: 'look', wait: 6 },
    { act: 'wink', wait: 8 },
  ],
  bubbles: () => [
    { go: 'vent', say: 'Bubble rides!' },
    { ride: true },
    { wait: 2 },
    { go: 'vent' },
    { ride: true },
    { say: pick(['Again!', 'One more!', 'Wheee!']), wait: 2 },
    { go: 'vent' },
    { ride: true },
    { act: 'dance', wait: 3 },
  ],
  castle: () => [
    { go: 'castle', say: pick(['Building time!', 'My castle needs a tower']) },
    { play: 'castle', act: 'dance', wait: 6 },
    { act: 'look', wait: 4 },
    { play: 'castle', act: 'dance', wait: 6 },
    { say: pick(['Looking good!', 'Fit for a king!', 'Almost done!']), wait: 4 },
    { play: 'castle', act: 'wink', wait: 5 },
  ],
  tour: () => [
    { go: 'w1', act: 'look', wait: 4 },
    { go: 'arch' },
    { visit: 'arch', stay: 0.3 },
    { go: 'w3', act: 'look', wait: 4 },
    { go: 'w5', act: 'wave', wait: 3 },
    { go: 'w6', act: 'look', wait: 5 },
    { go: 'garden', say: pick(['What a nice day', 'I love it here']), wait: 4 },
  ],
};

export function createAdventures() {
  let cur = null; // { name, steps, i, started, until }
  let last = null;
  const finds = (() => {
    try {
      return JSON.parse(localStorage.getItem('drip.finds') || '[]');
    } catch {
      return [];
    }
  })();
  const adv = {
    finds,
    get active() {
      return !!cur;
    },
    get name() {
      return cur && cur.name;
    },
    /** The spot he should be heading to right now (or null). */
    get spot() {
      return cur ? cur.spot : null;
    },
    start(name, t) {
      const names = Object.keys(ADVENTURES).filter((n) => n !== last);
      name = name && ADVENTURES[name] ? name : pick(names);
      last = name;
      cur = { name, steps: ADVENTURES[name](), i: -1, until: 0, spot: null, phase: 'next' };
      return name;
    },
    stop() {
      cur = null;
    },
    /**
     * Run the current step. `ctx` = { t, L, walker, pet, world, has(spot) }.
     * Returns true while an adventure is running.
     */
    step(ctx) {
      if (!cur) return false;
      const { t, L, walker, pet, world } = ctx;
      const pg = world.play;
      const D = walker.D;
      const s = cur.steps[cur.i];
      const here = (spot) => D.phase === 'here' && D.target === spot && !walker.busy;
      if (cur.phase === 'next') {
        cur.i++;
        const n = cur.steps[cur.i];
        if (!n) {
          cur = null;
          return false;
        }
        cur.phase = 'start';
        return true;
      }
      if (cur.phase === 'start') {
        if (s.go) {
          if (!L.spots[s.go]) {
            cur.phase = 'next';
            return true;
          }
          cur.spot = s.go;
          cur.phase = 'going';
          return true;
        }
        cur.phase = 'do';
      }
      if (cur.phase === 'going') {
        if (here(s.go)) cur.phase = 'do';
        return true;
      }
      if (cur.phase === 'do') {
        if (s.visit && pg) {
          const door = s.visit === 'wreck' ? pg.wreckDoor(L) : s.visit === 'cave' ? pg.caveDoor(L) : pg.archDoor(L);
          world.visiting = s.visit;
          if (door) walker.visit(door, s.stay || 8);
          pg.play(s.visit, L);
          cur.phase = 'busy';
          cur.until = t + 1;
          return true;
        }
        if (s.ride) {
          walker.ride();
          cur.phase = 'busy';
          cur.until = t + 1;
          return true;
        }
        if (s.play && pg) {
          const line = pg.play(s.play, L);
          if (line && !s.say) pet.say(line, 3);
        }
        if (s.fish && world.school) world.school.call(D.x, D.y - 240 * L.u, s.fish);
        if (s.find) {
          const f = pick(FINDS);
          finds.push({ what: f, when: Date.now() });
          try {
            localStorage.setItem('drip.finds', JSON.stringify(finds.slice(-60)));
          } catch {}
          pet.say(`I found ${f}!`, 3.5);
          pet.act('surprise');
        }
        if (s.act) pet.act(s.act);
        if (s.say) pet.say(s.say, 3);
        cur.until = t + (s.wait || 0.6);
        cur.phase = 'wait';
        return true;
      }
      if (cur.phase === 'busy') {
        // wait for the trip/ride to finish
        if (t > cur.until && !walker.busy && (D.phase === 'here' || D.phase === 'walk')) {
          cur.phase = 'wait';
          cur.until = t + (s.wait || 0.8);
        }
        return true;
      }
      if (cur.phase === 'wait') {
        if (t > cur.until) cur.phase = 'next';
        return true;
      }
      return true;
    },
  };
  return adv;
}
