// Approximate sun and moon positions. Accurate to well under a degree for the sun,
// a few degrees for the moon: plenty for drawing a sky.

const RAD = Math.PI / 180;

function horizon(eclLonDeg, d, lat, lon) {
  const e = (23.439 - 0.00000036 * d) * RAD;
  const L = eclLonDeg * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (((18.697374558 + 24.06570982441908 * d) % 24) + 24) % 24;
  const ha = (gmst * 15 + lon) * RAD - ra;
  const phi = lat * RAD;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(ha));
  return { alt: alt / RAD, az: ((az / RAD) % 360 + 360) % 360 };
}

const daysSinceJ2000 = (date) => date.getTime() / 86400000 - 10957.5;

function sunEclipticLongitude(d) {
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  return q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g);
}

/** Sun altitude (degrees above horizon) and azimuth (degrees from north, clockwise). */
export function sunPosition(date, lat, lon) {
  const d = daysSinceJ2000(date);
  return horizon(sunEclipticLongitude(d), d, lat, lon);
}

/** Moon phase 0..1 (0 = new, 0.5 = full) and lit fraction. */
export function moonPhase(date) {
  const synodic = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14); // a known new moon
  const p = (((date.getTime() - ref) / 86400000 / synodic) % 1 + 1) % 1;
  return { phase: p, lit: (1 - Math.cos(p * 2 * Math.PI)) / 2 };
}

/** Moon position, treating it as sitting on the ecliptic at its phase angle from the sun. */
export function moonPosition(date, lat, lon) {
  const d = daysSinceJ2000(date);
  const { phase } = moonPhase(date);
  return horizon(sunEclipticLongitude(d) + phase * 360, d, lat, lon);
}

/** Rough location from the PC's time zone, used until a city is chosen. */
export function guessLocation() {
  const lon = -new Date().getTimezoneOffset() / 4;
  return { lat: 40, lon: Math.max(-180, Math.min(180, lon)) };
}
