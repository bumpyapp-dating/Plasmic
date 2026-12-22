(async () => {
'use strict';
const $ = id => document.getElementById(id), A = Astronomy;
const { sin, cos, tan, asin, atan2, sqrt, hypot, PI, max, min, abs, round, floor, exp } = Math;
const D = PI / 180, MIN = 6e4, DAY = 864e5;
const clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const mod = (a, n) => ((a % n) + n) % n;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const vec = (ra, dec) => [cos(dec * D) * cos(ra * D), cos(dec * D) * sin(ra * D), sin(dec * D)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = hypot(...a); return a.map(x => x / l); };
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- catalogue ----------
let starRows, sky;
try {
  [starRows, sky] = await Promise.all(['stars.json', 'sky.json'].map(f => fetch(f).then(r => { if (!r.ok) throw Error(f); return r.json(); })));
} catch { $('where').textContent = 'The star catalogue did not load. Reload the page to try again.'; return; }

const BODIES = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Sun'];
const conName = Object.fromEntries(sky.con.map(c => [c.id, c.name]));
const stars = starRows.map(([hip, ra, dec, mag, bv, name, des, con]) => ({ kind: 'star', key: name ? 'star:' + name : 'hip:' + hip, hip, mag, bv, con, name: name || (des ? `${des} ${conName[con] || con}` : `HIP ${hip}`), proper: !!name, v: vec(ra, dec), tint: clamp(round((bv + .3) / .25), 0, 8), phase: hip % 97 }));
const dsos = [...sky.dso, ...EXTRA_DSO].map(([id, alt, type, mag, ra, dec, dim]) => ({ kind: 'dso', key: /^M\d+$/.test(id) ? id : 'dso:' + id, id, name: alt && alt !== id ? `${{ M31: 'Andromeda Galaxy', M33: 'Triangulum Galaxy' }[id] || alt}` : id, type, mag, size: parseFloat(dim) || 5, v: vec(ra, dec) }));
const cons = sky.con.map(c => ({ kind: 'con', key: 'con:' + c.id, id: c.id, name: c.name, en: c.en, rank: c.rank, v: vec(...c.at), lines: c.lines.map(l => l.map(p => vec(...p))) }));
const bodies = BODIES.map(name => ({ kind: 'body', key: 'body:' + name, name, v: [1, 0, 0], mag: 0 }));
const objects = new Map([...stars, ...dsos, ...cons, ...bodies].map(o => [o.key, o]));
const body = n => objects.get('body:' + n);

// ---------- state ----------
let saved = {};
try { saved = JSON.parse(localStorage.getItem('planetarium') || '{}'); } catch {}
const guessed = (() => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, alias = { 'Asia/Calcutta': 'Asia/Kolkata', 'Europe/Kiev': 'Europe/Kyiv', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'America/Buenos_Aires': 'America/Argentina/Buenos_Aires', 'Asia/Katmandu': 'Asia/Kathmandu' }[tz] || tz;
  const off = -new Date().getTimezoneOffset();
  return PLACES.find(p => p.tz === alias) || PLACES.find(p => p.tz.split('/')[0] === alias.split('/')[0] && round(offset(p.tz, Date.now()) / MIN) === off) || PLACES.find(p => round(offset(p.tz, Date.now()) / MIN) === off) || PLACES.find(p => p.name === 'London');
})();
const S = Object.assign({ place: null, dark: 0, show: {} }, saved);
S.show = Object.assign({ lines: true, names: true, stars: true, deep: true, milky: true, grid: false, air: true, red: false }, S.show);
let place = S.place && Number.isFinite(S.place.lat) && Number.isFinite(S.place.lon) ? S.place : guessed;
const save = () => { try { localStorage.setItem('planetarium', JSON.stringify({ place: S.place, dark: S.dark, show: S.show })); } catch {} };

let now = Date.now(), noon = 0, live = false, playing = false, observer, night, tour = [], stop = -1, picked = null, focus = null, tab = 'tour', flight = null, auto = false, autoAt = 0, voice = false;
const cam = { az: 180, alt: 25, fov: 95 };

// ---------- time in the chosen place ----------
function offset(tz, t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(t).map(x => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - floor(t / 1000) * 1000;
}
const local = t => new Date(t + offset(place.tz, t));
const noonOf = (y, m, d) => { const u = Date.UTC(y, m, d, 12); let t = u - offset(place.tz, u); return u - offset(place.tz, t); };
const noonBefore = t => { const l = local(t); return noonOf(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate() - (l.getUTCHours() < 12 ? 1 : 0)); };
const fmtTime = t => new Intl.DateTimeFormat(undefined, { timeZone: place.tz, hour: 'numeric', minute: '2-digit' }).format(t);
const fmtDay = (t, o) => new Intl.DateTimeFormat('en-GB', { timeZone: place.tz, day: 'numeric', month: 'long', ...o }).format(t);

// ---------- celestial mechanics ----------
// World axes are north, east, up. Rows of the matrix turn J2000 vectors into them.
function matrix(t) {
  const r = A.Rotation_EQJ_HOR(new Date(t), observer).rot;
  return [[r[0][0], r[1][0], r[2][0]], [-r[0][1], -r[1][1], -r[2][1]], [r[0][2], r[1][2], r[2][2]]];
}
const turn = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const altaz = w => ({ alt: asin(clamp(w[2], -1, 1)) / D, az: mod(atan2(w[1], w[0]) / D, 360) });
const bodyVec = (n, t) => { const v = A.Equator(n, new Date(t), observer, false, true).vec; return unit([v.x, v.y, v.z]); };
let M, sunAlt = -30, bodyStamp = 0;
function setBodies(force) {
  M = matrix(now);
  if (force || abs(now - bodyStamp) > 20000) {
    bodyStamp = now;
    for (const b of bodies) { b.v = bodyVec(b.name, now); const i = A.Illumination(b.name, new Date(now)); b.mag = i.mag; b.lit = i.phase_fraction; b.dist = i.geo_dist; b.ring = i.ring_tilt; }
  }
  sunAlt = altaz(turn(M, body('Sun').v)).alt;
}

const N = 288, SLOT = DAY / N;
function buildNight() {
  observer = new A.Observer(place.lat, place.lon, 0);
  const at = i => noon + i * SLOT, mats = [], vecs = {};
  for (let i = 0; i <= N; i++) mats.push(matrix(at(i)));
  for (const n of BODIES) {
    const ks = []; for (let i = 0; i <= N; i += 12) ks.push(bodyVec(n, at(i)));
    vecs[n] = mats.map((_, i) => { const k = min(floor(i / 12), ks.length - 2), f = i / 12 - k; return unit(ks[k].map((x, j) => mix(x, ks[k + 1][j], f))); });
  }
  night = { at, mats, vecs };
  night.alts = o => mats.map((m, i) => asin(clamp(dot(m[2], o.kind === 'body' ? vecs[o.name][i] : o.v), -1, 1)) / D);
  const sun = night.sun = night.alts(body('Sun'));
  const cross = (a, h, up) => { for (let i = 0; i < N; i++) if (up ? a[i] < h && a[i + 1] >= h : a[i] >= h && a[i + 1] < h) return at(i + (h - a[i]) / (a[i + 1] - a[i])); return null; };
  night.cross = cross;
  night.sunset = cross(sun, -.83, false); night.sunrise = cross(sun, -.83, true);
  night.dusk = cross(sun, -12, false); night.dawn = cross(sun, -12, true);
  night.full = cross(sun, -18, false);
  let low = 0; sun.forEach((a, i) => { if (a < sun[low]) low = i; });
  night.lowest = sun[low];
  night.start = night.dusk ?? (sun[0] < -12 ? at(floor(N / 4)) : night.lowest > -.83 ? at(low) : cross(sun, max(-6, night.lowest + .1), false) ?? at(low));
  night.end = night.dawn ?? (sun[N] < -12 ? at(N * 3 / 4) : at(low));
  if (night.end <= night.start) night.end = night.start + 36e5;
}

// Earliest moment in [from,to] when an object is above h with the Sun below s
function firstUp(alts, h, from, to, s) {
  for (let i = 0; i <= N; i++) { const t = night.at(i); if (t >= from - 1 && t <= to + SLOT && alts[i] >= h && night.sun[i] <= s) return max(from, min(t, to)); }
  return null;
}

// ---------- words ----------
const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const wind = az => WINDS[round(az / 45) % 8];
const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
function aim({ alt, az }) {
  if (alt > 75) return 'Look almost straight up';
  if (alt < 0) return 'Below the horizon at this time';
  const f = round(alt / 5) / 2, w = floor(f), n = f < 1 ? 'less than a fist' : `${NUM[w]}${f % 1 ? ' and a half' : ''} fist${f === 1 ? '' : 's'}`;
  return `Look ${wind(az)}, ${f < 1 ? '' : 'about '}${n} above the horizon`;
}
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
function moonPhase(t) {
  const p = A.MoonPhase(new Date(t)), lit = A.Illumination('Moon', new Date(t)).phase_fraction, pc = round(lit * 100);
  const name = pc <= 1 ? 'New Moon' : pc >= 99 ? 'Full Moon' : abs(p - 90) < 6 ? 'First quarter' : abs(p - 270) < 6 ? 'Last quarter' : (p < 180 ? 'Waxing ' : 'Waning ') + (lit < .5 ? 'crescent' : 'gibbous');
  return { name, pc, lit };
}
const bodyFacts = (n, t) => {
  const i = A.Illumination(n, new Date(t)), light = i.geo_dist * 499.005 / 60;
  return { mag: i.mag, light: n === 'Moon' ? '1.3 light seconds' : light < 100 ? `${round(light)} light minutes` : `${(light / 60).toFixed(1)} light hours`, con: A.Constellation(...(e => [e.ra, e.dec])(A.Equator(n, new Date(t), observer, false, true))).name };
};

// ---------- the tour ----------
function showerNow() {
  const mid = local(noon + DAY / 2), y = mid.getUTCFullYear();
  for (const [name, m, d, ra, dec, rate] of SHOWERS) {
    const off = round((Date.UTC(y, mid.getUTCMonth(), mid.getUTCDate()) - Date.UTC(y, m - 1, d)) / DAY);
    if (abs(off) <= 1) return { name, ra, dec, rate, off, v: vec(ra, dec) };
  }
  return null;
}
function buildTour(from) {
  const start = clamp(from ?? night.start, night.start, night.end), late = min(night.end, start + 2.5 * 36e5), out = [];
  const early = start === night.start ? night.sunset ?? start : start, dawn = night.sunrise ?? night.end;
  const moon = moonPhase(start), up = [], moonName = moon.name.includes('Moon') ? moon.name : moon.name.toLowerCase() + ' Moon', begun = start > (night.full ?? night.start) + 5 * MIN;
  for (const n of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) {
    const a = night.alts(body(n)), t = firstUp(a, 14, early, dawn, -8) ?? firstUp(a, 5, early, dawn, -6);
    if (t == null) continue;
    const f = bodyFacts(n, t); if (f.mag > 2.5) continue;
    up.push(n);
    const extra = n === 'Venus' || n === 'Mercury' ? ` It is ${round(A.Illumination(n, new Date(t)).phase_fraction * 100)}% lit tonight.` : '';
    out.push({ title: n, key: 'body:' + n, eye: 'body:' + n, t, fov: 52, text: `${n} is in ${f.con} tonight, and its light takes ${f.light} to reach you.${extra} ${PLANET_NOTES[n].text}`, tip: PLANET_NOTES[n].tip });
  }
  if (moon.pc >= 2) {
    const t = firstUp(night.alts(body('Moon')), 10, early, dawn, -6);
    if (t != null) out.push({ title: moon.name.includes('Moon') ? moon.name : `The Moon, ${moon.name.toLowerCase()}`, key: 'body:Moon', eye: 'body:Moon', t, fov: 48, text: `The Moon is ${moon.pc}% lit and in ${bodyFacts('Moon', t).con}. ${PLANET_NOTES.Moon.text}`, tip: moon.pc > 95 ? 'With the Moon this full there are few shadows, so craters look flat. Look instead for bright rays spreading from Tycho in the south.' : PLANET_NOTES.Moon.tip });
  }
  const picks = SIGHTS.map(s => {
    const o = { v: vec(s.ra, s.dec) }, a = night.alts(o), t = firstUp(a, 24, start, late, -5); if (t == null) return null;
    const i = round((t - noon) / SLOT); return { s, t, score: s.weight + min(a[min(N, i + 6)], 60) / 40 };
  }).filter(Boolean).sort((a, b) => b.score - a.score).filter((p, i, all) => p.s.id !== 'cygnus' || !all.some(q => q.s.id === 'triangle')).slice(0, 6);
  for (const { s, t } of picks) out.push({ title: s.name, v: vec(s.ra, s.dec), key: s.key, con: s.con, eye: s.eye, t, fov: s.fov, text: s.text, tip: s.tip });

  const north = place.lat >= 0, polar = abs(place.lat);
  if (polar > 12) {
    const crux = cons.find(c => c.id === 'Cru');
    out.push(north ? { bearings: 1, title: 'Find north first', key: 'star:Polaris', con: 'UMi', t: start, fov: 64, text: `Polaris, the pole star, hardly moves all night while everything else circles it. Its height above the horizon matches your latitude: ${round(polar)}° here.`, tip: 'The two stars at the front of the Plough’s pan point to it. Many people expect it to be the brightest star, but about 50 others beat it.' }
      : { bearings: 1, title: 'Find south first', v: turnBack(180, polar), con: 'Cru', t: start, fov: 72, text: `No bright star marks the southern pole. It is a patch of empty sky ${round(polar)}° above the southern horizon, and everything circles it through the night.`, tip: `Extend the long arm of the Southern Cross about four and a half times its length to get close${altaz(turn(matrix(start), crux.v)).alt < 10 ? ', once the Cross has climbed higher' : ''}.` });
  }
  const sh = showerNow();
  if (sh) {
    const t = firstUp(night.alts(sh), 20, start, night.end, -10);
    if (t != null) out.push({ title: `The ${sh.name}`, v: sh.v, shower: 1, t, fov: 90, text: `This meteor shower ${sh.off === 0 ? 'usually peaks around tonight' : sh.off < 0 ? 'usually peaks tomorrow night' : 'usually peaked last night'}. Meteors can appear anywhere, but trace them back and they all come from this point. Under a perfect sky with the point overhead, expect about ${sh.rate} an hour, and fewer in practice.`, tip: moon.pc > 60 ? `The Moon is ${moon.pc}% lit and will hide the faint ones, so look when it is low or keep it behind you.` : 'Lie back, give your eyes 20 minutes to adjust, and take in as much sky as you can.' });
  }
  // Same moment: sweep across the sky instead of jumping about.
  for (const s of out) { const v = s.v || (s.key.startsWith('body:') ? bodyVec(s.key.slice(5), s.t) : objects.get(s.key).v); s.az = altaz(turn(matrix(s.t), v)).az; }
  out.sort((a, b) => (b.bearings ? 1 : 0) - (a.bearings ? 1 : 0) || (abs(a.t - b.t) > 12 * MIN ? a.t - b.t : (north ? 1 : -1) * (mod(b.az - 0, 360) - mod(a.az - 0, 360))));
  // Twilight sights come before the general start; keep the clock moving forwards.
  const pre = out.filter(s => s.t < start - MIN), post = out.filter(s => s.t >= start - MIN), stops = [...pre, ...post];
  let clock = 0; stops.forEach(s => { clock = s.t = max(s.t, clock); });
  const first = stops.length ? min(start, stops[0].t) : start;
  const dark = night.lowest > -.83 ? 'The Sun does not set here tonight, so the stars stay hidden. Turn off daylight in Settings to see where they are.' : night.sunset == null ? 'The Sun does not rise here today, and midday brings only twilight.' : begun ? `The Sun set at ${fmtTime(night.sunset)}, and the sky is ${night.full ? 'fully dark' : 'as dark as it will get'}${night.dawn ? ` until twilight begins around ${fmtTime(night.dawn)}` : ''}.` : `The Sun sets at ${fmtTime(night.sunset)}. ${night.full ? `By ${fmtTime(night.full)} the last twilight is gone.` : 'Some twilight lingers all night at this time of year.'}`;
  stops.unshift({ intro: 1, title: up.length ? `${up.length === 1 ? 'One planet' : NUM[up.length][0].toUpperCase() + NUM[up.length].slice(1) + ' planets'} and a ${moon.pc < 2 ? 'moonless sky' : moonName}` : moon.pc < 2 ? 'A moonless night' : `A night with a ${moonName}`, t: first, view: { az: north ? 180 : 0, alt: 28, fov: 105 },
    text: `${dark} ${up.length ? `You can see ${list(up)} without a telescope ${begun ? 'between now and sunrise' : 'at some point tonight'}.` : 'None of the bright planets is well placed tonight.'} ${moon.pc < 2 ? 'The Moon is too thin to get in the way.' : `The Moon is ${moon.pc}% lit${moon.pc > 60 ? ' and will wash out the faintest stars' : ''}.`}`, tip: 'To measure the sky, hold a fist at arm’s length. It covers about 10 degrees, whatever your size.' });
  stops.push({ outro: 1, title: 'Take it outside', t: stops.at(-1).t, view: { az: north ? 180 : 0, alt: 45, fov: 125 }, text: 'Your eyes need about 20 minutes in the dark to reach full sensitivity, and one glance at a bright screen sets them back. Turn on red light in Settings before you go out, and turn your screen right down.', tip: 'Check your local forecast first. This planetarium always has clear skies, and yours may not.' });
  return stops;
}
const turnBack = (az, alt) => { const w = [cos(alt * D) * cos(az * D), cos(alt * D) * sin(az * D), sin(alt * D)], m = matrix(night.start); return [0, 1, 2].map(j => m[0][j] * w[0] + m[1][j] * w[1] + m[2][j] * w[2]); };

// ---------- skyline: heights in degrees for two ranges of hills ----------
const PW = 4096, near = new Float32Array(PW), far = new Float32Array(PW);
{
  const r = rng(77), wave = (x, l) => l.reduce((s, [f, a, p]) => s + a * sin(x * f + p), 0);
  for (let i = 0; i < PW; i++) { const x = i / PW * 2 * PI; far[i] = 3.6 + wave(x, [[2, 1, 1], [5, .8, 4], [11, .35, 2], [23, .16, 0], [51, .06, 1]]); near[i] = 1.5 + wave(x, [[3, .7, 2], [7, .35, 5], [16, .1, 1]]); }
  const base = near.slice();
  for (let k = 0; k < 330; k++) { // conifers in clumps
    const c = r() * PW, grove = sin(c / PW * 2 * PI * 4 + 1) + sin(c / PW * 2 * PI * 9); if (grove < .1 && r() > .12) continue;
    const h = 1 + r() * 2.1, w = h * 2.3;
    for (let d = -ceil(w); d <= ceil(w); d++) { const q = abs(d) / w; if (q > 1) continue; const j = mod(round(c + d), PW), tier = ((1 - q) * 4) % 1; near[j] = max(near[j], base[j] + h * (1 - q) * (.82 + .18 * tier)); }
  }
  const dome = round(318 / 360 * PW), rad = 24; // a little observatory in the north-west
  for (let d = -rad - 4; d <= rad + 4; d++) near[dome + d] = base[dome] + 1.1 + (abs(d) <= rad ? sqrt(rad * rad - d * d) / PW * 360 : 0);
}
function ceil(x) { return Math.ceil(x); }
const skyline = az => { const i = round(az / 360 * PW) % PW; return max(near[i], far[i]); };

// ---------- background shader: air, Milky Way, moonlight, hills ----------
const gc = $('gl'), gl = gc.getContext('webgl', { antialias: false, alpha: false });
const U = {}; let mwReady = false;
if (gl) {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision highp float;
uniform vec2 res;uniform float S,city,milky,red,air,sunAlt;uniform vec3 F,R,V,sun,moon;uniform float moonlit;uniform mat3 toEq;uniform sampler2D mw,hill;
float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*9.1)*.08;}
void main(){
 vec2 p=(gl_FragCoord.xy-.5*res)/S;float t=dot(p,p)/4.,c=(1.-t)/(1.+t);
 vec3 d=normalize(c*F+(p.x*R+p.y*V)/(1.+t));
 float alt=degrees(asin(clamp(d.z,-1.,1.))),a=max(alt,0.),az=atan(d.y,d.x);
 float day=smoothstep(-7.,4.,sunAlt)*air,tw=smoothstep(-18.,-3.,sunAlt)*air;
 vec2 sd=normalize(sun.xy+1e-5),dd=normalize(d.xy+1e-5);float side=.5+.5*dot(sd,dd);
 float low=exp(-a/16.),vlow=exp(-a/6.);
 vec3 col=mix(vec3(.008,.050,.085),vec3(.035,.155,.185),low)+vec3(.13,.055,.04)*vlow;
 col+=vec3(.20,.145,.10)*city*(exp(-a/26.)*.75+.16);
 vec3 e=toEq*d;float ra=atan(e.y,e.x)/6.2831853;
 if(milky>0.){vec3 q=e*5.;vec3 warp=vec3(n(q*2.),n(q*2.+7.),n(q*2.+13.))-.5;vec3 w=normalize(e+warp*.07);
  float m=texture2D(mw,vec2(fract(atan(w.y,w.x)/6.2831853),.5-asin(clamp(w.z,-1.,1.))/3.14159265)).r;
  float dust=fbm(e*9.+3.);m=m*(.35+1.25*dust);m*=smoothstep(.0,.12,m);
  float fade=milky*(1.-exp(-a/9.))*(1.-smoothstep(-15.,-8.,sunAlt)*air);
  col+=(vec3(.50,.60,.62)*m+vec3(.42,.27,.20)*m*m)*fade*.8;}
 col+=moonlit*(vec3(.012,.05,.068)+vec3(.24,.32,.32)*exp(-acos(clamp(dot(d,moon),-1.,1.))*9.));
 vec3 glow=mix(vec3(.10,.22,.30),vec3(.93,.50,.38),pow(side,2.)*exp(-a/11.));
 float dip=clamp(-sunAlt/18.,0.,1.);
 col+=glow*tw*(1.-day*.6)*mix(1.,.45,dip)*(low*.55+vlow*.65*pow(side,3.)+.12*(1.-dip));
 vec3 blue=mix(vec3(.17,.42,.62),vec3(.62,.80,.84),exp(-a/20.));
 col=mix(col,blue,day*.94);
 float sa=acos(clamp(dot(d,sun),-1.,1.));col+=air*step(-3.,sunAlt)*(vec3(1.,.85,.6)*exp(-sa*7.)*.5+vec3(1.,.96,.85)*smoothstep(.012,.008,sa));
 vec4 hl=texture2D(hill,vec2(fract(az/6.2831853),.5));float nr=hl.r*12.,fr=hl.g*12.,px=60./S;
 vec3 hz=mix(vec3(.03,.085,.10),vec3(.30,.44,.42),day)+vec3(.12,.085,.06)*city*.5+glow*tw*(1.-day)*.13*side+moonlit*vec3(.03,.045,.045);
 vec3 gd=mix(vec3(.010,.032,.038),vec3(.13,.22,.17),day)+moonlit*vec3(.008,.014,.014);
 col=mix(col,hz*(.75+.25*smoothstep(-1.,fr,alt)),smoothstep(fr+px,fr-px,alt));
 col=mix(col,gd*(.72+.5*n(d*vec3(60.,60.,190.))*smoothstep(0.,-12.,alt)),smoothstep(nr+px,nr-px,alt));
 col+=(h(vec3(gl_FragCoord.xy,1.))-.5)/160.;
 float l=dot(col,vec3(.3,.5,.2));col=mix(col,vec3(l*1.1,l*.10,l*.06),red);
 gl_FragColor=vec4(col,1.);}`));
  gl.linkProgram(p); gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  for (const u of ['res', 'S', 'city', 'milky', 'red', 'air', 'sunAlt', 'F', 'R', 'V', 'sun', 'moon', 'moonlit', 'toEq', 'mw', 'hill']) U[u] = gl.getUniformLocation(p, u);
  const tex = (unitNo, wrap) => { gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  const px = new Uint8Array(PW * 4); for (let i = 0; i < PW; i++) { px[i * 4] = near[i] / 12 * 255; px[i * 4 + 1] = far[i] / 12 * 255; px[i * 4 + 3] = 255; }
  tex(1, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, PW, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.uniform1i(U.mw, 0); gl.uniform1i(U.hill, 1);
  const img = new Image(); img.onload = () => { tex(0, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); mwReady = true; }; img.src = sky.milkyWay;
}

// ---------- projection (stereographic, so constellations keep their shape) ----------
const sc = $('stars'), g = sc.getContext('2d');
let W = 1, H = 1, dpr = 1, scale = 1, Fv, Rv, Vv;
function setCamera() {
  const a = cam.az * D, h = cam.alt * D;
  Fv = [cos(h) * cos(a), cos(h) * sin(a), sin(h)]; Rv = [-sin(a), cos(a), 0]; Vv = [-sin(h) * cos(a), -sin(h) * sin(a), cos(h)];
  scale = max(W, H) / 2 / (2 * tan(cam.fov * D / 4));
}
function project(w) {
  const c = dot(w, Fv); if (c < -.6) return null;
  const k = 2 / (1 + c); return [W / 2 + scale * k * dot(w, Rv), H / 2 - scale * k * dot(w, Vv)];
}
const fromAltAz = (az, alt) => [cos(alt * D) * cos(az * D), cos(alt * D) * sin(az * D), sin(alt * D)];
const onScreen = (p, m = 20) => p && p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < H + m;
const above = w => { if (w[2] > .23) return true; const { alt, az } = altaz(w); return alt > skyline(az); };

const TINTS = ['#a9c4ff', '#bcd2ff', '#d6e3ff', '#f3f6ff', '#fff7ea', '#ffeccb', '#ffdba6', '#ffc68c', '#ffb07a'];
const glow = (hex, hard) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(hard, hex); r.addColorStop(hard + .12, hex + '66'); r.addColorStop(.6, hex + '18'); r.addColorStop(1, hex + '00'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return c; };
const sprites = TINTS.map(t => glow(t, .2)), redSprite = glow('#ff4a38', .2), fuzz = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#dcecefcc'); r.addColorStop(.35, '#bcd6dc55'); r.addColorStop(1, '#bcd6dc00'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return c; })();

let shots = [], nextShot = 0, hot = [], shown = 0;
function limit() {
  let l = [6.2, 5, 3.5][S.dark] + clamp(Math.log2(85 / cam.fov), -.4, 3) * .9;
  if (S.show.air) {
    l = min(l, mix(l, -4, step(-14, 1, sunAlt)));
    const m = altaz(turn(M, body('Moon').v)); if (m.alt > 0 && S.dark < 2) l -= body('Moon').lit * .5;
  }
  return l;
}
function text(s, x, y, col, size, weight = 400, align = 'center') { g.font = `${weight} ${size}px "Josefin Sans",Futura,sans-serif`; g.textAlign = align; g.fillStyle = col; g.fillText(s, x, y); }

function draw(ms) {
  setCamera(); setBodies();
  const red = S.show.red, ink = red ? '255,90,74' : '232,243,238', accent = red ? '#ff5a48' : '#ff9c86';
  const moon = body('Moon'), mw = turn(M, moon.v), ma = altaz(mw), sw = turn(M, body('Sun').v), moonlit = S.show.air && ma.alt > -2 ? moon.lit * clamp((ma.alt + 2) / 20, 0, 1) : 0;
  if (gl) {
    gl.viewport(0, 0, gc.width, gc.height); const q = gc.width / W;
    gl.uniform2f(U.res, gc.width, gc.height); gl.uniform1f(U.S, scale * q); gl.uniform1f(U.city, S.show.air ? [0, .3, 1][S.dark] : 0);
    gl.uniform1f(U.milky, mwReady && S.show.milky ? [1, .4, .03][S.dark] * (1 - moonlit * .45) : 0); gl.uniform1f(U.red, red ? 1 : 0); gl.uniform1f(U.air, S.show.air ? 1 : 0); gl.uniform1f(U.sunAlt, sunAlt);
    gl.uniform3fv(U.F, Fv); gl.uniform3fv(U.R, Rv); gl.uniform3fv(U.V, Vv); gl.uniform3fv(U.sun, sw); gl.uniform3fv(U.moon, mw); gl.uniform1f(U.moonlit, moonlit);
    gl.uniformMatrix3fv(U.toEq, false, [M[0][0], M[0][1], M[0][2], M[1][0], M[1][1], M[1][2], M[2][0], M[2][1], M[2][2]]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.textBaseline = 'middle';
  hot = []; const boxes = [], lim = limit(), night01 = S.show.air ? 1 - step(-9, 0, sunAlt) : 1;
  const label = (s, x, y, col, size, weight) => { g.font = `${weight || 400} ${size}px "Josefin Sans"`; const w = g.measureText(s).width / 2 + 5, b = [x - w, y - size * .7, x + w, y + size * .7]; if (b[0] < 2 || b[2] > W - 2 || (b[1] < 92 && b[0] < 340) || boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return; boxes.push(b); text(s, x, y, col, size, weight); };

  const path = pts => { let pen = false; for (const w of pts) { const p = above(w) && project(w); if (!p) { pen = false; continue; } pen ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); pen = true; } };
  if (S.show.grid) {
    g.beginPath(); g.lineWidth = 1; g.strokeStyle = `rgba(${ink},.17)`;
    for (let a = 0; a < 360; a += 30) path(Array.from({ length: 30 }, (_, i) => fromAltAz(a, i * 3)));
    for (let h = 15; h < 90; h += 15) path(Array.from({ length: 121 }, (_, i) => fromAltAz(i * 3, h)));
    g.stroke();
    for (let h = 30; h < 90; h += 30) { const p = project(fromAltAz(cam.az, h)); if (onScreen(p)) label(h + '°', p[0], p[1], `rgba(${ink},.6)`, 13); }
  }

  const hi = focus?.con || (picked?.kind === 'con' ? picked.id : null);
  if (S.show.lines || hi) for (const c of cons) {
    const on = c.id === hi; if (!S.show.lines && !on) continue;
    if (dot(turn(M, c.v), Fv) < -.3) continue;
    g.beginPath(); g.lineWidth = on ? 2 : 1; g.strokeStyle = on ? accent : `rgba(${ink},${.26 * night01})`;
    for (const l of c.lines) { // leave a gap round each star, as printed atlases do
      let a = null, aw = null; for (const v of l) { const w = turn(M, v), p = project(w); const u1 = above(w), u2 = a && above(aw); if (a && u1 !== u2) path(Array.from({ length: 13 }, (_, i) => unit(w.map((x, k) => mix(aw[k], x, i / 12))))); else if (p && a && u1) { const dx = p[0] - a[0], dy = p[1] - a[1], n = hypot(dx, dy), q = min(6, n / 4) / (n || 1); g.moveTo(a[0] + dx * q, a[1] + dy * q); g.lineTo(p[0] - dx * q, p[1] - dy * q); } a = p; aw = w; }
    }
    g.stroke();
  }

  const zoom = clamp(90 / cam.fov, .8, 6), late = [];
  if (S.show.deep) for (const o of dsos) {
    if (o.mag > lim + 1.5 && o !== picked) continue;
    const w = turn(M, o.v); if (!above(w)) continue; const p = project(w); if (!onScreen(p)) continue;
    const r = clamp(o.size / 60 * D * scale * .6, 4, 160); g.globalAlpha = clamp(.3 + (lim - o.mag) * .16, .15, .85) * night01; if (!red) g.drawImage(fuzz, p[0] - r, p[1] - r, r * 2, r * 2); g.globalAlpha = 1;
    hot.push([p[0], p[1], max(10, min(r, 26)), o, 2]);
    if (S.show.names && (o.mag < lim - .8 && o.name !== o.id && o.size > 20 || cam.fov < 25)) o !== picked && late.push([o.name, p[0], p[1] + (focus?.key === o.key ? 40 : min(r, 30) + 9), `rgba(${ink},.72)`, 13]);
  }
  const tw = !calm.matches; shown = 0;
  for (const s of stars) {
    if (s.mag > lim) break;
    const c = dot(turn3(s.v), Fv); if (c < -.3 || !above(tmp)) continue; const p = project(tmp); if (!onScreen(p)) continue; shown++;
    const b = lim - s.mag; let r = (.45 + b * .19 + b * b * .036) * min(1.35, .85 + zoom * .12), al = clamp(.28 + b * .2, 0, 1);
    if (tw && s.mag < 3.6) { const k = exp(-tmp[2] * 3.2) * .5 + .05; al *= 1 - k * (.5 + .5 * sin(ms * .009 + s.phase * 1.7) * sin(ms * .0053 + s.phase)); }
    g.globalAlpha = al; const z = r * 5; g.drawImage(red ? redSprite : sprites[s.tint], p[0] - z / 1, p[1] - z, z * 2, z * 2);
    if (s.mag < 5) hot.push([p[0], p[1], 9 + r, s, s.mag < 2.5 ? 1.2 : 0]);
    if (S.show.names && S.show.stars && s.proper && s !== picked && s.mag < min(lim - 2.6, 1.7 + zoom * .75)) late.push([s.name, p[0], p[1] + r + 12, `rgba(${ink},.8)`, 14]);
  }
  g.globalAlpha = 1;

  const pole = project(turn(M, [0, 0, 1]));
  for (const o of bodies) {
    if (o.name === 'Sun' && (S.show.air && sunAlt < -1)) continue;
    const w = turn(M, o.v); if (!above(w)) continue; const p = project(w); if (!onScreen(p, 60)) continue;
    if (o.mag > lim + 1.6 && o !== picked && o.name !== 'Sun') continue;
    const true1 = (o.name === 'Moon' || o.name === 'Sun' ? .26 : 0) * D * scale;
    let r;
    if (o.name === 'Moon') {
      r = max(true1, 13); const sp = project(unit(w.map((x, i) => x + .02 * (sw[i] - x * dot(w, sw))))), a = sp ? atan2(sp[1] - p[1], sp[0] - p[0]) : 0, up = pole ? atan2(pole[1] - p[1], pole[0] - p[0]) + PI / 2 : 0;
      disc(g, p[0], p[1], r, { lit: o.lit, sun: a, up, kind: 'Moon', red, dark: red ? '#1c0505' : '#17333b' });
    } else {
      r = o.name === 'Sun' ? max(true1, 9) : clamp(3.6 - o.mag * .75, 1.6, 7);
      const z = r * 4.6; g.drawImage(red ? redSprite : planetSprite(o.name), p[0] - z, p[1] - z, z * 2, z * 2);
    }
    hot.push([p[0], p[1], max(r, 14), o, 5]); if (S.show.names) label(o.name, p[0], p[1] + (o === (focus ? spot(focus) : picked) ? 41 : r + 13), red ? '#ff7a68' : o.mag > 4 ? '#ffffff99' : '#fff', o.mag > 4 ? 14 : 16, o.mag > 4 ? 400 : 600);
  }

  const aimed = focus ? spot(focus) : picked, tgt = aimed && !aimed.plain && aimed.kind !== 'con' && aimed.v;
  if (tgt) {
    const w = turn(M, tgt), p = project(w);
    if (onScreen(p) && w[2] > 0) { const r = 26 + (calm.matches ? 0 : sin(ms * .003) * 2); g.strokeStyle = accent; g.lineWidth = 2; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(p[0], p[1], r, k * PI / 2 + .35, (k + 1) * PI / 2 - .35); g.stroke(); } }
  }
  if (picked && picked.kind !== 'body') { const w = turn(M, picked.v), p = project(w); if (onScreen(p) && above(w)) label(picked.name, p[0], p[1] + 40, accent, 16, 600); }
  if (S.show.names) {
    for (const c of cons) { if (c.rank > (cam.fov > 85 ? 1 : cam.fov > 60 ? 2 : 3) && c.id !== hi) continue; const w = turn(M, c.v); if (!above(w)) continue; const p = project(w); if (!onScreen(p, 0)) continue; if (night01 > .3 || c.id === hi) label(c.name, p[0], p[1], c.id === hi ? accent : `rgba(${ink},${.62 * night01})`, 17, c.id === hi ? 600 : 400); }
    for (const l of late) label(...l);
  }
  for (const c of cons) { const w = turn(M, c.v); if (!above(w)) continue; const p = project(w); if (onScreen(p, 0)) hot.push([p[0], p[1], 34, c, -30]); }

  // meteors
  if (tw && sunAlt < -8 && !red) {
    const sh = night.shower;
    if (ms > nextShot) { if (nextShot) { const s = fromAltAz(cam.az + (Math.random() - .5) * cam.fov, 25 + Math.random() * 45), rw = sh ? turn(M, sh.v) : fromAltAz(cam.az + 60, 60); const d = unit(s.map((x, i) => x - rw[i])); shots.push({ s, d, t: ms, l: .12 + Math.random() * .16 }); } nextShot = ms + (sh ? 5000 : 16000) * (.5 + Math.random()); }
    shots = shots.filter(s => ms - s.t < 900);
    for (const s of shots) {
      const q = (ms - s.t) / 900, at = f => project(unit(s.s.map((x, i) => x + s.d[i] * s.l * f))), a = at(max(0, q * 1.3 - .35)), b = at(min(1, q * 1.3)); if (!a || !b) continue;
      const gr = g.createLinearGradient(...a, ...b); gr.addColorStop(0, '#fff0'); gr.addColorStop(1, `rgba(240,255,250,${sin(q * PI)})`); g.strokeStyle = gr; g.lineWidth = 2; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
    }
  } else shots = [];

  // observatory door light, and compass points
  { const p = project(fromAltAz(318, near[round(318 / 360 * PW)] - 2.6)); if (onScreen(p) && sunAlt < -3) { const z = max(2, scale * .003); g.fillStyle = accent; g.fillRect(p[0] - z / 2, p[1] - z, z, z * 1.6); } }
  for (let i = 0; i < 8; i++) { const p = project(fromAltAz(i * 45, -3.2)); if (onScreen(p, 40)) text(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i], p[0], p[1], i % 2 ? `rgba(${ink},.7)` : accent, i % 2 ? 15 : 22, 600); }
}
const tmp = [0, 0, 0]; const turn3 = v => { tmp[0] = dot(M[0], v); tmp[1] = dot(M[1], v); tmp[2] = dot(M[2], v); return tmp; };
const pSprites = {}; const planetSprite = n => pSprites[n] ??= glow(PLANET_NOTES[n].colour, .24);

// ---------- discs and the eyepiece ----------
const MARIA = [[-.28, -.42, .3, .24], [.22, -.36, .2, .17], [.42, -.12, .2, .17], [.62, -.3, .1, .13], [-.55, .02, .26, .42], [-.18, .4, .2, .16], [-.5, .46, .12, .11], [.52, .16, .15, .2], [.34, .26, .1, .1]];
function disc(c, x, y, r, { lit, sun, up = 0, kind, red, dark }) {
  c.save(); c.translate(x, y);
  if (kind === 'Moon' && r < 50) { const h = c.createRadialGradient(0, 0, r * .9, 0, 0, r * 2.6); h.addColorStop(0, red ? '#ff4a3830' : `rgba(236,244,234,${.32 * lit})`); h.addColorStop(1, '#fff0'); c.fillStyle = h; c.beginPath(); c.arc(0, 0, r * 2.6, 0, 7); c.fill(); }
  c.fillStyle = dark; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
  c.rotate(sun); c.beginPath(); c.arc(0, 0, r, -PI / 2, PI / 2); const a = r * (1 - 2 * lit); c.ellipse(0, 0, abs(a), r, 0, PI / 2, -PI / 2, a > 0); c.closePath(); c.clip(); c.rotate(-sun);
  const f = c.createRadialGradient(-r * .2, -r * .2, 0, 0, 0, r), base = red ? '#ff5a48' : kind === 'Moon' ? '#f6f3e6' : PLANET_NOTES[kind].colour;
  f.addColorStop(0, base); f.addColorStop(1, red ? '#b83022' : kind === 'Moon' ? '#cfd0c4' : base); c.fillStyle = f; c.fillRect(-r, -r, r * 2, r * 2);
  c.rotate(up);
  if (kind === 'Moon') { c.fillStyle = red ? '#8a1c1266' : '#8e9a9a88'; for (const [mx, my, a1, b1] of MARIA) { c.beginPath(); c.ellipse(mx * r, my * r, a1 * r, b1 * r, .3, 0, 7); c.fill(); } if (r > 30) { c.fillStyle = '#fffdf0'; for (const [mx, my, q] of [[-.08, .72, .05], [-.3, -.12, .04], [-.62, -.2, .025]]) { c.beginPath(); c.arc(mx * r, my * r, q * r, 0, 7); c.fill(); } } }
  if (kind === 'Mars') { c.fillStyle = '#a3502f99'; c.beginPath(); c.ellipse(0, r * .15, r * .75, r * .2, -.15, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, -r * .95, r * .34, r * .14, 0, 0, 7); c.fill(); }
  c.restore();
}
function eyepiece(cv, key) {
  const o = objects.get(key); if (!o) return ''; const q = min(2, devicePixelRatio || 1), Z = 148; cv.width = cv.height = Z * q; const c = cv.getContext('2d'); c.scale(q, q); c.translate(Z / 2, Z / 2);
  const red = S.show.red; c.fillStyle = red ? '#0c0101' : '#041419'; c.fillRect(-Z, -Z, Z * 2, Z * 2);
  const r = rng([...key].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7) >>> 1 || 7), dotStar = (x, y, s, tint = 3, al = 1) => { c.globalAlpha = al; c.drawImage(red ? redSprite : sprites[tint], x - s * 4, y - s * 4, s * 8, s * 8); c.globalAlpha = 1; };
  const field = n => { for (let i = 0; i < n; i++) dotStar((r() - .5) * Z, (r() - .5) * Z, .5 + r() * .5, floor(r() * 6), .6); };
  const cloud = (x, y, a, b, rot, col, al) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(a, b); const h = c.createRadialGradient(0, 0, 0, 0, 0, 1); h.addColorStop(0, col); h.addColorStop(1, col + '00'); c.globalAlpha = al; c.fillStyle = h; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); };
  const col = red ? '#c23a2c' : '#bcd8d8'; let note = 'Drawn to suggest a small telescope’s view.';
  if (o.kind === 'body') {
    if (o.name === 'Moon') { disc(c, 0, 0, 56, { lit: o.lit, sun: A.MoonPhase(new Date(now)) < 180 === place.lat >= 0 ? 0 : PI, up: place.lat < 0 ? PI : 0, kind: 'Moon', red, dark: '#12292f' }); note = 'The Moon’s phase tonight, much as binoculars show it.'; }
    else if (o.name === 'Jupiter') {
      const R = 17, jm = A.JupiterMoons(new Date(now)), J = A.GeoVector('Jupiter', new Date(now), true), v = unit([J.x, J.y, J.z]), e = unit([-v[1], v[0], 0]), tilt = 71492 / 149597870.7;
      field(6); c.save(); c.scale(1, .94); c.beginPath(); c.arc(0, 0, R, 0, 7); c.clip(); c.fillStyle = red ? '#ff5a48' : '#f7e3c4'; c.fillRect(-R, -R, R * 2, R * 2); c.fillStyle = red ? '#8a1c12' : '#b98563'; c.fillRect(-R, -7, R * 2, 4); c.fillRect(-R, 3, R * 2, 5); c.restore();
      const n = [e[1] * v[2] - e[2] * v[1], e[2] * v[0] - e[0] * v[2], e[0] * v[1] - e[1] * v[0]], names = [['Io', jm.io], ['Europa', jm.europa], ['Ganymede', jm.ganymede], ['Callisto', jm.callisto]], seen = [];
      for (const [nm, m] of names) { const p = [m.x, m.y, m.z], x = -dot(p, e) / tilt * 2.55, y = dot(p, n) / tilt * 2.55; if (hypot(x, y) > 5) { dotStar(x, y, 1.6, 4); seen.push([x, nm]); } }
      note = `Its moons at ${fmtTime(now)}, left to right with north up: ${seen.sort((a, b) => a[0] - b[0]).map(s => s[1]).join(', ')}. The disc is enlarged.`;
    } else if (o.name === 'Saturn') {
      const b = abs(sin((o.ring || 0) * D)), R = 24, ring = half => { for (const [w, cl, lw] of [[2.05, red ? '#a32a1e' : '#c9b78c', 7], [1.62, red ? '#d8402f' : '#efe0b4', 10]]) { c.strokeStyle = cl; c.lineWidth = 1; for (let k = -lw / 2; k <= lw / 2; k += .6) { c.beginPath(); c.ellipse(0, 0, R * w + k, max(.5, (R * w + k) * b), 0, half ? 0 : PI, half ? PI : 2 * PI); c.stroke(); } } };
      field(6); c.rotate(-.12); ring(false); c.fillStyle = red ? '#ff5a48' : '#f1dca6'; c.beginPath(); c.ellipse(0, 0, R, R * .92, 0, 0, 7); c.fill(); c.fillStyle = red ? '#b83022' : '#d8bd82'; c.fillRect(-R * .93, 4, R * 1.86, 4); ring(true); note = `The rings are tilted ${abs(o.ring).toFixed(0)}° towards us tonight${abs(o.ring) < 8 ? ', so they look thin' : ''}.`;
    } else if (o.name === 'Sun') { dotStar(0, 0, 14, 4); note = 'Seen only through a certified solar filter.'; }
    else { const R = { Mercury: 14, Venus: 26, Mars: 22, Uranus: 9, Neptune: 7 }[o.name], elong = A.PairLongitude(o.name, 'Sun', new Date(now)); field(5); disc(c, 0, 0, R, { lit: o.lit, sun: (elong < 180) === (place.lat >= 0) ? 0 : PI, up: place.lat < 0 ? PI : 0, kind: o.name, red, dark: '#0a2026' }); note = `${round(o.lit * 100)}% of the side facing us is lit.`; }
  } else if (o.kind === 'star') {
    field(12);
    if (o.name === 'Albireo') { dotStar(-9, 4, 5, 7); dotStar(12, -7, 3, 0); note = 'A gold star and a blue one, side by side.'; }
    else { c.strokeStyle = red ? '#ff5a4855' : TINTS[o.tint] + '66'; c.lineWidth = 1; c.beginPath(); c.moveTo(-46, 0); c.lineTo(46, 0); c.moveTo(0, -46); c.lineTo(0, 46); c.stroke(); dotStar(0, 0, 9, o.tint); note = `Through any telescope a star stays a point. Its colour is ${starColour(o.bv)[0]}.`; }
  } else {
    const t = o.type;
    if (o.id === 'M45') { const P = [[0, 0, 4], [-24, 7, 3.2], [22, -6, 3.2], [9, -20, 3], [27, -20, 2.8], [18, 12, 3], [-25, -1, 2.2], [31, -11, 2], [17, -25, 2]]; for (const p of P) cloud(p[0], p[1], 15, 12, .5, red ? '#a02418' : '#7fb0e0', .28); field(40); for (const p of P) dotStar(p[0], p[1], p[2], 0); note = 'The blue haze shows in photographs, but not to the eye.'; }
    else if (o.id === 'Double Cluster') { for (const cx of [-28, 26]) for (let i = 0; i < 70; i++) { const d = 26 * r() ** 1.4, a = r() * 7; dotStar(cx + d * cos(a), d * sin(a), .5 + r() * 1.2, floor(r() * 4)); } field(40); }
    else if (t === 'gc') { cloud(0, 0, 52, 52, 0, col, .75); for (let i = 0; i < 420; i++) { const d = 52 * r() ** 2.1, a = r() * 7; dotStar(d * cos(a), d * sin(a), .35 + r() * .5, 3 + floor(r() * 4), .75); } }
    else if (t === 'oc' || t === 'pos') { for (let i = 0; i < 80; i++) { const d = 54 * r() ** .8, a = r() * 7; dotStar(d * cos(a), d * sin(a), .5 + r() * r() * 2.2, floor(r() * 6)); } }
    else if (t === 'pn') { const h = c.createRadialGradient(0, 0, 8, 0, 0, 24); h.addColorStop(0, col + '33'); h.addColorStop(.6, col); h.addColorStop(1, col + '00'); c.fillStyle = h; c.beginPath(); c.ellipse(0, 0, 24, 19, .4, 0, 7); c.fill(); field(24); }
    else if (t === 's' || t === 'e' || t === 'i') { field(26); const big = o.id === 'M31', k = t === 's' ? (big ? .26 : .55) : t === 'e' ? .8 : .6; cloud(0, 0, big ? 70 : 42, (big ? 70 : 42) * k, -.7, col, .5); cloud(0, 0, 20, 20 * (k + .15), -.7, red ? '#ff6a58' : '#f4f3e6', .9); if (big) { cloud(18, 14, 6, 5, 0, col, .8); cloud(-22, -8, 9, 5, .8, col, .6); } if (t === 'i') for (let i = 0; i < 70; i++) dotStar((r() - .5) * 74, (r() - .5) * 44, .5 + r() * .6, 1, .8); note = 'Photographs gather far more light, so to the eye it looks like soft grey mist.'; }
    else { for (let i = 0; i < 16; i++) { const a = r() * 5 - 1; cloud(cos(a) * 24 * r(), sin(a) * 24 * r() - 4, 14 + r() * 26, 9 + r() * 18, r() * 3, red ? '#a02418' : i % 3 ? '#a9d4cc' : '#e0a9a6', .22); } field(26); for (const [x, y] of [[-3, -2], [3, -3], [0, 2], [5, 2]]) dotStar(x, y, 1.6, 1); note = 'To the eye it is mostly grey-green. The pinks show in photographs.'; }
  }
  return note;
}
const starColour = bv => bv < 0 ? ['blue-white', 'over 10,000 °C'] : bv < .3 ? ['white', 'about 7,500 to 10,000 °C'] : bv < .6 ? ['yellow-white', 'about 6,000 to 7,500 °C'] : bv < .85 ? ['yellow', 'about 5,000 to 6,000 °C'] : bv < 1.4 ? ['orange', 'about 3,700 to 5,000 °C'] : ['red-orange', 'below about 3,700 °C'];

// ---------- motion ----------
function flyTo(target, fov, t = now, cb) {
  const w = typeof target === 'function' ? target(t) : target, dest = w.length ? altaz(w) : w;
  const to = { az: dest.az, alt: clamp(dest.alt, 12, 86), fov }; live = live && t === now;
  if (calm.matches) { Object.assign(cam, to); setTime(t); cb?.(); return; }
  const daz = mod(to.az - cam.az + 180, 360) - 180;
  flight = { t0: performance.now(), dur: 1500 + min(1500, abs(daz) * 7 + abs(t - now) / 2e4), from: { ...cam }, daz, to, time: [now, t], cb };
}
function vecAt(o) { return t => turn(matrix(t), o.kind === 'body' ? bodyVec(o.name, t) : o.v); }
function setTime(t) {
  now = t; bodyStamp = 0; syncClock();
}
let lastMin = null;
function syncClock() {
  $('scrub').value = round((now - noon) / MIN);
  const s = fmtTime(now); if (s === lastMin) return; lastMin = s;
  $('clock').textContent = s; $('scrub').setAttribute('aria-valuetext', s);
}
let last = 0, sizeKey = '';
function frame(ms) {
  requestAnimationFrame(frame); const dt = min(100, ms - last); last = ms;
  if (document.hidden) return;
  if (flight) {
    const f = flight, q = clamp((ms - f.t0) / f.dur, 0, 1), e = q < .5 ? 4 * q ** 3 : 1 - (2 - 2 * q) ** 3 / 2, lift = sin(q * PI) * min(35, abs(f.daz) * .3);
    cam.az = mod(f.from.az + f.daz * e, 360); cam.alt = mix(f.from.alt, f.to.alt, e); cam.fov = min(140, mix(f.from.fov, f.to.fov, e) + lift); now = mix(f.time[0], f.time[1], e); syncClock();
    if (q === 1) { flight = null; bodyStamp = 0; f.cb?.(); }
  } else if (playing) { now = min(noon + DAY, now + dt * 600); if (now >= noon + DAY) setPlaying(false); syncClock(); }
  else if (live) { now = Date.now(); if (now > noon + DAY) { goNow(); } syncClock(); }
  if (keys.size) { const k = cam.fov * dt / 1400; if (keys.has('ArrowLeft')) cam.az = mod(cam.az - k, 360); if (keys.has('ArrowRight')) cam.az = mod(cam.az + k, 360); if (keys.has('ArrowUp')) cam.alt = min(89, cam.alt + k); if (keys.has('ArrowDown')) cam.alt = max(-12, cam.alt - k); }
  if (auto && autoAt && ms > autoAt) { autoAt = 0; stop < tour.length - 1 ? goStop(stop + 1) : setAuto(false); }
  draw(ms);
}
function resize() {
  const r = $('sky').getBoundingClientRect(); W = max(1, r.width); H = max(1, r.height); dpr = min(2, devicePixelRatio || 1);
  sc.width = W * dpr; sc.height = H * dpr; const q = min(1.5, dpr); gc.width = W * q; gc.height = H * q; drawBand();
}

// ---------- the ribbon: colour of the sky through 24 hours, and the height of what you follow ----------
function drawBand() {
  const c = $('band'), r = c.getBoundingClientRect(); if (!r.width || !night) return; c.width = r.width * dpr; c.height = r.height * dpr; const x = c.getContext('2d'); x.scale(dpr, dpr);
  const red = S.show.red, stopsC = red ? [[-18, [22, 3, 3]], [0, [70, 14, 12]], [10, [110, 26, 20]]] : [[-18, [9, 38, 48]], [-12, [22, 66, 82]], [-6, [84, 104, 116]], [-1, [214, 132, 108]], [4, [150, 190, 200]], [20, [108, 170, 194]]];
  const col = a => { let i = 0; while (i < stopsC.length - 2 && a > stopsC[i + 1][0]) i++; const [p, q] = [stopsC[i], stopsC[i + 1]], f = clamp((a - p[0]) / (q[0] - p[0]), 0, 1); return `rgb(${p[1].map((v, k) => round(mix(v, q[1][k], f)))})`; };
  const w = r.width, h = r.height, gr = x.createLinearGradient(0, 0, w, 0); for (let i = 0; i <= N; i += 3) gr.addColorStop(i / N, col(night.sun[i])); x.fillStyle = gr; x.fillRect(0, 0, w, h);
  const o = focus?.key && objects.get(focus.key) || picked;
  if (o) { const a = night.alts(o); x.beginPath(); x.moveTo(0, h); a.forEach((v, i) => x.lineTo(i / N * w, h - max(0, v) / 90 * (h - 6))); x.lineTo(w, h); x.fillStyle = red ? '#ff5a4866' : '#eff4ee38'; x.fill(); }
  x.font = '500 13px Figtree,sans-serif'; x.textBaseline = 'top'; x.textAlign = 'center';
  const every = w < 380 ? 6 : w < 620 ? 4 : 2;
  for (let hr = every; hr < 24; hr += every) { const X = hr / 24 * w, t = noon + hr * 36e5; x.fillStyle = '#ffffff40'; x.fillRect(X, 22, 1, h); const day = night.sun[hr * 12] > -3; x.fillStyle = red ? '#ff8a7c' : day ? '#08222a' : '#eff4ee'; x.fillText(new Intl.DateTimeFormat(undefined, { timeZone: place.tz, hour: 'numeric' }).format(t), X, 6); }
}

// ---------- panels ----------
const span = o => {
  const a = night.alts(o), up = night.cross(a, -.3, true), down = night.cross(a, -.3, false); let hi = 0; a.forEach((v, i) => { if (v > a[hi]) hi = i; });
  return { up, down, top: night.at(hi), best: a[hi], always: min(...a) > 0, never: a[hi] < 0 };
};
const rowsHtml = r => `<dl class="rows">${r.filter(x => x[1]).map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
const check = (id, label, on) => `<label class="check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}>${label}</label>`;

function showTab(t) { tab = t; picked = null; $('card').hidden = true; for (const b of document.querySelectorAll('[role=tab]')) { b.setAttribute('aria-selected', b.dataset.tab === t); $(b.dataset.tab).hidden = b.dataset.tab !== t; } focus = t === 'tour' && stop > 0 ? tour[stop] : null; if (focus && !focus.key && !focus.v) focus = null; drawBand(); }

function renderTour() {
  const s = tour[max(0, stop)], began = stop >= 0, at = max(0, stop), lastStop = at === tour.length - 1, v = s.view ? null : (o => o.kind === 'body' ? bodyVec(o.name, s.t) : o.v)(spot(s));
  $('tour').innerHTML = `<div aria-live="polite"><h2>${esc(s.title)}</h2></div>
${v ? `<p class="aim">${esc(aim(altaz(turn(matrix(s.t), v))))} at ${esc(fmtTime(s.t))}</p>` : ''}
<p>${esc(s.text)}</p>${s.eye ? '<div class="view"><canvas id="eye" role="img" aria-label="Illustration of the view through a telescope"></canvas><p id="eyenote"></p></div>' : ''}
<p class="tip">${esc(s.tip)}</p>
<div class="step">${began ? `<button id="prev" ${at ? '' : 'disabled'}>Back</button>` : ''}<button id="next" class="go">${!began ? 'Start the tour' : lastStop ? 'Start again' : 'Next: ' + esc(short(tour[at + 1].title))}</button></div>
<div class="opts">${check('auto', 'Move on automatically', auto)}${'speechSynthesis' in window ? check('voice', 'Read aloud', voice) : ''}</div>
<ol class="stops" aria-label="Tour stops">${tour.map((x, i) => `<li><button data-stop="${i}" ${i === at && began ? 'aria-current="step"' : ''}><span>${esc(fmtTime(x.t))}</span>${esc(x.title)}</button></li>`).join('')}</ol>`;
  if (s.eye) requestAnimationFrame(() => { const c = $('eye'); if (c) { const keep = now; now = s.t; setBodies(true); $('eyenote').textContent = eyepiece(c, s.eye); now = keep; bodyStamp = 0; } });
}
const spot = s => { const o = s.key && objects.get(s.key); return o && o.kind !== 'con' ? o : s.v ? { v: s.v, plain: !!s.key } : o; };
const short = s => s.length > 22 ? s.replace(/^The /, '').split(/ and |, /)[0] : s;
function goStop(i) {
  hush(); stop = i; const s = tour[i]; setPlaying(false); live = false; picked = null; showTab('tour'); renderTour(); $('body').scrollTop = 0;
  const o = s.key && objects.get(s.key);
  flyTo(s.view || (s.v ? t => turn(matrix(t), s.v) : vecAt(o)), s.view ? s.view.fov : s.fov, s.t); schedule();
}
function hush() { autoAt = 0; if ('speechSynthesis' in window) speechSynthesis.cancel(); }
function schedule() {
  const s = tour[stop]; if (!s) return;
  if (voice) { const u = new SpeechSynthesisUtterance(`${s.title}. ${s.text} ${s.tip}`), id = stop; u.lang = 'en'; u.rate = .95; u.onend = () => { if (auto && voice && stop === id) autoAt = performance.now() + 1500; }; speechSynthesis.speak(u); }
  else if (auto) autoAt = performance.now() + 5000 + (s.text.length + s.tip.length) * 62;
}
function setAuto(v) { auto = v; autoAt = 0; if ($('auto')) $('auto').checked = v; }

function renderTonight() {
  const mp = moonPhase(night.start), rows = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'].map(n => {
    const o = body(n), a = night.alts(o), dawn = night.sunrise ?? noon + DAY, dusk = night.sunset ?? noon; let first = null, end = null;
    for (let i = 0; i <= N; i++) if (a[i] > 5 && night.sun[i] < -6 && night.at(i) >= dusk && night.at(i) <= dawn) { first ??= night.at(i); end = night.at(i); }
    return `<button data-key="${o.key}"><b>${n}</b><span>${first ? `${fmtTime(first)} to ${fmtTime(end)}` : 'Not well placed'}${n === 'Uranus' || n === 'Neptune' ? '<br>needs binoculars' : ''}</span></button>`;
  }).join('');
  const sh = night.shower;
  $('tonight').innerHTML = `<h2>${esc(fmtDay(noon))} in ${esc(place.name)}</h2>
${rowsHtml([['Sunset', night.sunset ? fmtTime(night.sunset) : 'None today'], ['Fully dark from', night.full ? fmtTime(night.full) : night.lowest > -18 ? 'Twilight all night' : 'All day'], ['Sunrise', night.sunrise ? fmtTime(night.sunrise) : 'None tomorrow'], ['Moon', `${mp.name}, ${mp.pc}% lit`], ['Meteor shower', sh ? `${sh.name}, up to about ${sh.rate} an hour` : 'None near its peak']])}
<h3>When each one is in view</h3><div class="rows">${rows}</div><p class="fine">In view means above 5° with the Sun at least 6° below the horizon. Choose one to see it at its best.</p>`;
}

function pick(o, fly) {
  hush(); setAuto(false); picked = o; focus = null; for (const id of ['tour', 'tonight', 'settings']) $(id).hidden = true; $('card').hidden = false; renderCard(); $('body').scrollTop = 0; drawBand();
  if (fly) { const p = altaz(vecAt(o)(now)); if (p.alt > 2) flyTo(vecAt(o), o.kind === 'con' ? 58 : min(cam.fov, 55)); else if (!span(o).never) best(o); }
}
function best(o) {
  const a = night.alts(o); let k = -1; for (let i = 0; i <= N; i++) if (night.sun[i] < -8 && a[i] > 0 && (k < 0 || a[i] > a[k])) k = i;
  if (k < 0) a.forEach((v, i) => { if (k < 0 || v > a[k]) k = i; });
  setPlaying(false); live = false; flyTo(vecAt(o), o.kind === 'con' ? 58 : 50, night.at(k), () => { if (picked === o) renderCard(); });
}
function renderCard() {
  const o = picked; if (!o) return; const p = altaz(vecAt(o)(now)), sp = span(o); let kind = '', txt = '', rows = [], eye = o.key;
  if (o.kind === 'body') { const f = bodyFacts(o.name, now); kind = o.name === 'Moon' ? 'Earth’s moon' : o.name === 'Sun' ? 'Star' : 'Planet'; txt = `${PLANET_NOTES[o.name].text} ${PLANET_NOTES[o.name].tip}`; rows = [['In the constellation', f.con], ['Light takes', f.light.replace('light ', '')], ['Brightness', `magnitude ${f.mag.toFixed(1).replace('-', '−')}`]]; }
  else if (o.kind === 'star') { const c = starColour(o.bv); kind = `Star in ${conName[o.con] || o.con}`; const s = SIGHTS.find(x => x.key === o.key); txt = s ? s.text : `A ${c[0]} star. Its colour suggests a surface temperature of ${c[1]}.`; rows = [['Brightness', `magnitude ${o.mag.toFixed(1).replace('-', '−')}`], ['Colour', c[0]], ['Catalogue number', `HIP ${o.hip}`]]; }
  else if (o.kind === 'dso') { const d = DSO_TYPES[o.type]; kind = d[0] + (o.id !== o.name ? `, ${o.id}` : ''); const s = SIGHTS.find(x => x.key === o.key); txt = s ? `${s.text} ${s.tip}` : d[1]; rows = [['Brightness', `magnitude ${o.mag}`], ['Best seen with', o.mag < 4.5 ? 'your eyes, from a dark place' : o.mag < 7.5 ? 'binoculars' : 'a telescope']]; }
  else { eye = null; kind = o.en.toLowerCase() === o.name.toLowerCase() ? 'Constellation' : `Constellation, the ${o.en}`; const s = SIGHTS.find(x => x.con === o.id); txt = s ? s.text : ''; const b = stars.find(x => x.con === o.id); rows = [['Brightest star', b && `${b.name}, magnitude ${b.mag.toFixed(1)}`]]; }
  rows.push(['Rises', sp.always ? 'Never sets here' : sp.never ? 'Never rises here' : sp.up && fmtTime(sp.up)], ['Highest', !sp.never && `${fmtTime(sp.top)}, ${round(sp.best)}° up`], ['Sets', !sp.always && !sp.never && sp.down && fmtTime(sp.down)]);
  $('card').innerHTML = `<h2>${esc(o.name)}</h2><p>${esc(kind)}</p><p class="aim">${esc(aim(p))}${p.alt >= 0 ? ` at ${esc(fmtTime(now))}` : ''}</p>${eye ? '<div class="view"><canvas id="ceye" role="img" aria-label="Illustration of the view through a telescope"></canvas><p id="cnote"></p></div>' : ''}${txt ? `<p>${esc(txt)}</p>` : ''}${rowsHtml(rows)}<div class="step"><button id="close">Close</button>${sp.never ? '' : '<button id="best" class="go">See it at its best tonight</button>'}</div>`;
  if (eye) { setBodies(true); $('cnote').textContent = eyepiece($('ceye'), eye); }
}

// ---------- wiring ----------
function setPlaying(v) { playing = v; if (v) { live = false; hush(); setAuto(false); flight = null; } $('play').textContent = v ? 'Pause' : 'Play'; $('play').setAttribute('aria-pressed', v); if (!v && picked) renderCard(); }
function header() { $('where').textContent = `${place.name}, ${fmtDay(noon, { weekday: 'long' })}`; const l = local(noon); $('date').value = `${l.getUTCFullYear()}-${String(l.getUTCMonth() + 1).padStart(2, '0')}-${String(l.getUTCDate()).padStart(2, '0')}`; }
function rebuild(t, fresh) {
  hush(); flight = null; buildNight(); night.shower = showerNow(); const real = Date.now(), dark = real > night.start && real < night.end;
  tour = buildTour(dark ? real : null); stop = -1; now = t ?? tour[0].t; bodyStamp = 0; lastMin = null; setBodies(true); header(); renderTour(); renderTonight(); if (picked) renderCard(); syncClock(); drawBand();
  if (fresh) Object.assign(cam, tour[0].view);
}
// "Tonight" is the coming night, unless it is still dark from the last one.
function pickNight() { const t = Date.now(); noon = noonBefore(t); buildNight(); if (t > (night.sunrise ?? noon + DAY)) noon = noonBefore(noon + DAY + 2 * 36e5); }
function goNow() { hush(); setAuto(false); setPlaying(false); const t = Date.now(), n = noonBefore(t); if (n !== noon) { noon = n; rebuild(t); } else setTime(t); live = true; if (picked) renderCard(); }

const keys = new Set(), pts = new Map(); let moved = 0, pinch = 0;
const zoomBy = k => { flight = null; cam.fov = clamp(cam.fov * k, 4, 140); };
sc.addEventListener('pointerdown', e => { sc.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; pinch = 0; sc.classList.add('drag'); });
sc.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += abs(dx) + abs(dy);
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomBy(pinch / d); pinch = d; moved = 99; return; }
  if (moved < 5) return; flight && finish(); cam.az = mod(cam.az - dx / scale / D / max(.25, cos(cam.alt * D)), 360); cam.alt = clamp(cam.alt + dy / scale / D, -12, 89);
});
function finish() { const f = flight; flight = null; setTime(f.time[1]); f.cb?.(); }
const lift = e => { if (!pts.delete(e.pointerId)) return; pinch = 0; if (!pts.size) sc.classList.remove('drag'); if (e.type === 'pointerup' && moved < 5) { const r = sc.getBoundingClientRect(); hit(e.clientX - r.left, e.clientY - r.top); } };
sc.addEventListener('pointerup', lift); sc.addEventListener('pointercancel', lift);
sc.addEventListener('wheel', e => { e.preventDefault(); zoomBy(exp(clamp(e.deltaY, -120, 120) * .0016)); }, { passive: false });
function hit(x, y) { let b = null, s = 1e9; for (const [hx, hy, r, o, bonus] of hot) { const d = hypot(hx - x, hy - y); if (d < r + 8 && d - bonus * 3 < s) { s = d - bonus * 3; b = o; } } if (b) { flight && finish(); setPlaying(false); pick(b); } }
sc.addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) { keys.add(e.key); flight && finish(); } else if (e.key === '+' || e.key === '=') zoomBy(.85); else if (e.key === '-') zoomBy(1.18); else if (e.key === ' ') setPlaying(!playing); else if (e.key === 'Enter') hit(W / 2, H / 2); else return; e.preventDefault(); });
sc.addEventListener('keyup', e => keys.delete(e.key)); sc.addEventListener('blur', () => keys.clear());
$('zin').onclick = () => zoomBy(.75); $('zout').onclick = () => zoomBy(1.33);
$('turn').addEventListener('click', e => { const a = e.target.dataset.az; if (!a) return; flight && finish(); flyTo(a === 'up' ? { az: cam.az, alt: 86 } : { az: +a, alt: 25 }, max(70, cam.fov)); });
$('play').onclick = () => { if (!playing && now >= noon + DAY - MIN) setTime(night.start); setPlaying(!playing); }; $('now').onclick = goNow;
$('scrub').addEventListener('input', e => { flight = null; live = false; hush(); setAuto(false); if (playing) setPlaying(false); now = noon + e.target.value * MIN; syncClock(); if (picked) renderCard(); });
document.querySelector('nav').addEventListener('click', e => { if (e.target.dataset.tab) showTab(e.target.dataset.tab); });
document.querySelector('nav').addEventListener('keydown', e => { const t = ['tour', 'tonight', 'settings'], d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = t[mod(t.indexOf(tab) + d, 3)]; showTab(n); document.querySelector(`[data-tab=${n}]`).focus(); } });
$('body').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'next') goStop(stop < 0 ? 1 : stop === tour.length - 1 ? 0 : stop + 1), $('next')?.focus({ preventScroll: true }); else if (b.id === 'prev') goStop(stop - 1);
  else if (b.dataset.stop) goStop(+b.dataset.stop); else if (b.dataset.key) { const o = objects.get(b.dataset.key); pick(o); span(o).never || best(o); }
  else if (b.id === 'close') showTab(tab); else if (b.id === 'best') best(picked);
});
$('tour').addEventListener('change', e => { if (e.target.id === 'auto') auto = e.target.checked; if (e.target.id === 'voice') voice = e.target.checked; hush(); if (stop >= 0) schedule(); });

const index = [...bodies, ...cons, ...dsos, ...stars.filter(s => s.proper)], fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = new Map(index.map(o => [o, fold([o.name, o.id && o.kind === 'dso' ? o.id : '', o.en || ''].join(' '))]));
$('q').addEventListener('input', () => {
  const q = fold($('q').value.trim()), h = $('hits'); h.hidden = !q; if (!q) return;
  const f = index.filter(o => words.get(o).includes(q)).sort((a, b) => fold(b.name).startsWith(q) - fold(a.name).startsWith(q)).slice(0, 7);
  h.innerHTML = f.length ? f.map(o => `<li><button data-key="${esc(o.key)}">${esc(o.name)}<span>${esc(o.kind === 'body' ? (o.name === 'Moon' || o.name === 'Sun' ? 'Solar System' : 'Planet') : o.kind === 'con' ? 'Constellation' : o.kind === 'star' ? 'Star' : DSO_TYPES[o.type][0])}</span></button></li>`).join('') : '<li><p>Nothing by that name. Try Orion, Vega, M31 or Jupiter.</p></li>';
});
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') $('hits').querySelector('button')?.click(); if (e.key === 'Escape') { $('q').value = ''; $('hits').hidden = true; } if (e.key === 'ArrowDown') { e.preventDefault(); $('hits').querySelector('button')?.focus(); } });
$('hits').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $('hits').hidden = true; $('q').value = ''; setPlaying(false); pick(objects.get(b.dataset.key), true); });
document.addEventListener('pointerdown', e => { if (!e.target.closest('#find')) $('hits').hidden = true; });

const sorted = [...PLACES].sort((a, b) => a.name.localeCompare(b.name));
$('place').innerHTML = sorted.map(p => `<option>${esc(p.name)}</option>`).join('') + '<option value="custom">Other coordinates…</option>';
function placeForm() { const known = PLACES.some(p => p.name === place.name); $('place').value = known ? place.name : 'custom'; $('coords').hidden = known; $('lat').value = place.lat; $('lon').value = place.lon; }
function move(p) { place = S.place = p; save(); const l = $('date').value.split('-').map(Number); noon = noonOf(l[0], l[1] - 1, l[2]); live = false; setPlaying(false); rebuild(null, true); }
$('place').onchange = e => { if (e.target.value === 'custom') { $('coords').hidden = false; $('lat').focus(); custom(); } else { move(PLACES.find(p => p.name === e.target.value)); placeForm(); } };
function custom() { if ($('lat').value === '' || $('lon').value === '') return; const lat = clamp(+$('lat').value, -89.9, 89.9), lon = clamp(+$('lon').value, -180, 180); move({ name: `${abs(lat).toFixed(1)}° ${lat < 0 ? 'S' : 'N'}, ${abs(lon).toFixed(1)}° ${lon < 0 ? 'W' : 'E'}`, lat, lon, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }); }
$('lat').onchange = $('lon').onchange = custom;
$('date').onchange = e => { const [y, m, d] = e.target.value.split('-').map(Number); if (!y || y < 1900 || y > 2100) { header(); return; } noon = noonOf(y, m - 1, d); live = false; setPlaying(false); rebuild(null, true); };
document.querySelectorAll('[name=dark]').forEach(r => { r.checked = +r.value === S.dark; r.onchange = () => { S.dark = +r.value; save(); }; });
$('toggles').innerHTML = [['lines', 'Constellation lines'], ['names', 'Names'], ['stars', 'Star names'], ['deep', 'Clusters, nebulae and galaxies'], ['milky', 'Milky Way'], ['grid', 'Height and direction grid'], ['air', 'Daylight, twilight and moonlight'], ['red', 'Red light, to protect night vision']].map(([k, l]) => check('t-' + k, l, S.show[k])).join('');
const applyRed = () => document.documentElement.classList.toggle('red', S.show.red);
$('toggles').addEventListener('change', e => { S.show[e.target.id.slice(2)] = e.target.checked; applyRed(); save(); drawBand(); if (tour.length) renderTour(); });

// ---------- begin ----------
applyRed(); const ro = new ResizeObserver(resize); ro.observe($('sky')); ro.observe($('ribbon'));
const begin = d => {
  if (d && d.place && Number.isFinite(d.noon)) { place = d.place; noon = d.noon; } else { d = null; pickNight(); }
  placeForm(); rebuild(null, true); resize(); showTab('tour');
  if (d) { if (d.stop > 0 && d.stop < tour.length) goStop(d.stop); if (d.tab) showTab(d.tab); flight = null; setTime(d.now); Object.assign(cam, d.cam); }
  else { const t = Date.now(); if (t > night.start && t < night.end) { live = true; } }
  document.fonts?.ready.then(drawBand); requestAnimationFrame(frame);
};
window.claude?.hot?.snapshot?.(() => ({ place, noon, now, stop, tab, cam: { ...cam } }));
window.claude?.hot?.ready ? window.claude.hot.ready(begin) : begin(window.claude?.hot?.data);
window.planetarium = { get state() { return { now, noon, stop, tour, cam, night, shown, place, sunAlt, hot }; }, objects, altaz, vecAt, project, matrix, turn };
})();
