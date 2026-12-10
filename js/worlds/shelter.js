// Taking shelter: when lightning strikes, Drip flinches, scurries to his clam and hides
// in it, trembling, peeking out now and then. Once the storm has gone quiet for a while
// he peeks out, lets out a big sigh of relief, and comes back out.
//
// step() is called once a frame with whether the world wants him under cover and whether
// he's arrived at his clam. It returns where he should be and how hidden he is.

export function createShelter({ calmSecs = 6, reliefSecs = 2.4 } = {}) {
  let state = 'out'; // out | going | hiding | relief
  let k = 0; // how hunkered down he is, 0..1
  let calm = 0;
  let t = 0;
  let peekAt = 3;
  let peek = 0;
  let reliefT = 0;
  return {
    get state() {
      return state;
    },
    get peek() {
      return peek;
    },
    /**
     * `want`: the world wants him under cover. `atBed`: he's standing in his clam.
     * Returns { spot, hide: { k, peek }, act } where act is a one-off ('sigh') to play.
     */
    step(dt, { want, atBed }) {
      t += dt;
      let act = null;
      if (state === 'out' && want) state = 'going';
      if (state === 'going' && atBed) state = 'hiding';
      if (state === 'going' && !want) state = 'out';
      if (state === 'hiding') {
        calm = want ? 0 : calm + dt;
        // every few seconds he peeks over the rim, then ducks back down
        peekAt -= dt;
        if (peekAt <= 0) peekAt = 3 + Math.random() * 4;
        const pk = peekAt > 0 && peekAt < 1.1 ? Math.sin((peekAt / 1.1) * Math.PI) : 0;
        peek += (pk - peek) * Math.min(1, dt * 8);
        if (calm > calmSecs) {
          state = 'relief';
          reliefT = 0;
          act = 'sigh';
        }
      }
      if (state === 'relief') {
        reliefT += dt;
        if (want) state = 'hiding';
        else if (reliefT > reliefSecs) state = 'out';
      }
      const target = state === 'hiding' ? 1 : state === 'relief' ? 0.15 : 0;
      k += (target - k) * Math.min(1, dt * (target > k ? 5 : 2.5));
      if (state !== 'hiding') peek *= Math.max(0, 1 - dt * 6);
      const spot = state === 'going' || state === 'hiding' || state === 'relief' ? 'bed' : null;
      return { spot, hide: { k, peek }, act, inside: state === 'hiding' || state === 'relief' };
    },
  };
}
