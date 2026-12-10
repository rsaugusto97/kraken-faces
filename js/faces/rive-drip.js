// Optional Rive Drip. When assets/drip.riv exists, Drip's body, face and outfits can be
// drawn by Rive (hand-rigged, mesh-deformed animation); otherwise the code Drip is used.
// The world, his hops, squash springs, lean and shadow stay in code and wrap whatever
// draws him. The contract below is what the .riv's state machine must expose.
//
//   artboard  "Drip", 640 x 840 (same box as the code Drip: feet at y 774, centred x 320)
//   state machine "Drip", inputs:
//     mood   number  0 happy 1 chill 2 busy 3 gaming 4 hot 5 tired 6 drowsy 7 sleep 8 stretch
//     doing  number  0 none 1 code 2 write 3 design 4 work 5 read 6 chat 7 call 8 game 9 watch
//     hat    number  0 none 1 santa 2 nightcap 3 party 4 beanie (more can be added)
//     lookX, lookY   number  -1..1 where he's looking
//     bop    number  0..1 music beat (sound level)
//     talk   boolean his speech bubble is up
//     triggers: hop, land, wave, dance, wink, surprise, yawn, look, drink

export const MOODS = ['happy', 'chill', 'busy', 'gaming', 'hot', 'tired', 'drowsy', 'sleep', 'stretch'];
export const DOINGS = ['none', 'code', 'write', 'design', 'work', 'read', 'chat', 'call', 'game', 'watch'];
export const HATS = ['none', 'santa', 'nightcap', 'party', 'beanie'];
export const TRIGGERS = ['hop', 'land', 'wave', 'dance', 'wink', 'surprise', 'yawn', 'look', 'drink'];
export const BOX = { w: 640, h: 840 };

const here = new URL('.', import.meta.url);
let runtime = null;

export function loadRuntime() {
  if (runtime) return runtime;
  runtime = new Promise((resolve, reject) => {
    if (window.rive) return resolve(window.rive);
    const s = document.createElement('script');
    s.src = new URL('../vendor/rive/rive.js', here).href;
    s.onload = () => {
      window.rive.RuntimeLoader.setWasmUrl(new URL('../vendor/rive/rive.wasm', here).href);
      resolve(window.rive);
    };
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return runtime;
}

/**
 * Load a Rive Drip. Resolves to null when there's no file (the code Drip carries on).
 * The returned object draws into its own canvas; blit `canvas` wherever Drip goes.
 */
export async function loadRiveDrip(src = new URL('../../assets/drip.riv', here).href, { scale = 1 } = {}) {
  try {
    const head = await fetch(src, { method: 'GET' });
    if (!head.ok) return null;
    const buffer = await head.arrayBuffer();
    const rive = await loadRuntime();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(BOX.w * scale);
    canvas.height = Math.round(BOX.h * scale);
    const r = await new Promise((resolve, reject) => {
      const inst = new rive.Rive({
        buffer,
        canvas,
        artboard: 'Drip',
        stateMachines: 'Drip',
        autoplay: true,
        layout: new rive.Layout({ fit: rive.Fit.Contain, alignment: rive.Alignment.Center }),
        onLoad: () => resolve(inst),
        onLoadError: (e) => reject(e),
      });
    });
    const inputs = {};
    for (const i of r.stateMachineInputs('Drip') || []) inputs[i.name] = i;
    const missing = ['mood', 'doing', 'hat', 'lookX', 'lookY', 'bop', 'talk', ...TRIGGERS].filter((n) => !inputs[n]);
    const set = (name, v) => {
      const i = inputs[name];
      if (i && i.value !== v) i.value = v;
    };
    return {
      canvas,
      rive: r,
      missing,
      inputs: Object.keys(inputs),
      /** Push Drip's state in each frame; only changed values reach Rive. */
      update({ mood = 'happy', doing = null, hat = null, look = [0, 0], bop = 0, talk = false } = {}) {
        set('mood', Math.max(0, MOODS.indexOf(mood)));
        set('doing', Math.max(0, DOINGS.indexOf(doing || 'none')));
        set('hat', Math.max(0, HATS.indexOf(hat || 'none')));
        set('lookX', look[0]);
        set('lookY', look[1]);
        set('bop', bop);
        set('talk', !!talk);
      },
      /** Fire a one-shot: hop, land, wave, dance, wink, surprise, yawn, look, drink. */
      fire(name) {
        if (inputs[name] && inputs[name].fire) inputs[name].fire();
      },
      destroy() {
        r.cleanup();
      },
    };
  } catch (e) {
    console.warn('Rive Drip not loaded, using the code Drip', e);
    return null;
  }
}
