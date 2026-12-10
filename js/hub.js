// The Drip app's hub: a WebSocket on 127.0.0.1:3747 that the cooler, the desktop and the
// tray app all join, so there is one Drip between them.
//
// Messages are small JSON objects with a type in `t`:
//   world    the brain's snapshot: where Drip is, any trip, care, nudges, what he says
//   mon      PC stats the cooler gets from NZXT CAM, forwarded to the brain
//   sys      from the app: idle seconds, away/busy, desktop showing, CPU load
//   do       commands: water, call (to the desktop), home (back to the cooler)
//   settings newer settings (the newest `updated` wins)
//
// In the side-by-side simulator (sim.html) the hub is an in-page bus instead.

export const HUB_PORT = 3747;

/** Was this page served by the Drip app? */
export const servedByApp = () => /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && Number(location.port) === HUB_PORT;

export function connectHub({ url } = {}) {
  const handlers = {};
  const hub = {
    connected: false,
    on(type, fn) {
      (handlers[type] || (handlers[type] = [])).push(fn);
      return hub;
    },
    send() {},
  };
  const deliver = (msg) => {
    if (!msg || typeof msg.t !== 'string') return;
    for (const fn of handlers[msg.t] || []) fn(msg);
    for (const fn of handlers['*'] || []) fn(msg);
  };

  // Simulator: an in-page bus shared by both views.
  if (window.__dripBus) {
    const bus = window.__dripBus;
    const me = Symbol('peer');
    hub.connected = true;
    hub.send = (msg) => bus.dispatchEvent(Object.assign(new Event('msg'), { msg, from: me }));
    bus.addEventListener('msg', (e) => {
      if (e.from !== me) deliver(e.msg);
    });
    return hub;
  }

  const target = url || (servedByApp() ? `ws://${location.host}/ws` : `ws://127.0.0.1:${HUB_PORT}/ws`);
  let ws = null;
  let wait = 1000;
  const open = () => {
    try {
      ws = new WebSocket(target);
    } catch {
      setTimeout(open, (wait = Math.min(30000, wait * 2)));
      return;
    }
    ws.onopen = () => {
      hub.connected = true;
      wait = 1000;
      deliver({ t: 'open' });
    };
    ws.onmessage = (e) => {
      try {
        deliver(JSON.parse(e.data));
      } catch {
        /* ignore */
      }
    };
    ws.onclose = () => {
      if (hub.connected) deliver({ t: 'close' });
      hub.connected = false;
      ws = null;
      setTimeout(open, (wait = Math.min(30000, wait * 2)));
    };
    ws.onerror = () => {
      /* onclose follows */
    };
  };
  hub.send = (msg) => {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  };
  open();
  return hub;
}
