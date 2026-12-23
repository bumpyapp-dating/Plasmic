(async () => {
const $ = id => document.getElementById(id), TAU = Math.PI * 2, RAD = Math.PI / 180;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let D, W;
try { [D, W] = await Promise.all(['data.json', 'vendor/countries-110m.json'].map(u => fetch(u).then(r => { if (!r.ok) throw r.status; return r.json(); }))); }
catch { $('sub').textContent = 'The numbers didn’t load. Please reload the page.'; $('sub').style.display = 'block'; return; }

/* ---------- data ---------- */
const MS = D.months, N = MS.length, LAST = N - 1;
const MN = {'06': 'June', '07': 'July', '08': 'August', '09': 'September', 10: 'October', 11: 'November', 12: 'December', '01': 'January', '02': 'February', '03': 'March', '04': 'April', '05': 'May'};
const long = i => MN[MS[i].slice(5)], short = i => long(i).slice(0, 3), full = i => `${long(i)} ${MS[i].slice(0, 4)}`;
const quarter = i => { const q = `${MS[i].slice(0, 4)}Q${Math.ceil(MS[i].slice(5) / 3)}`; return D.metrics[0].g[q] ? q : q < '2026Q3' ? '2026Q3' : '2026Q4'; };
const trim = (n, d) => String(+n.toFixed(d)), comma = n => Math.round(n).toLocaleString('en-US');
const COLORS = {met: '#3DCF52', close: '#FBDE66', behind: '#F15873', none: '#ADADAD'}, WORDS = {met: 'At goal', close: 'Close', behind: 'Behind', none: 'No data'};
const AREAS = ['SEO', 'GEO / AI visibility', 'Web organic search', 'App & users'], AREA = {'SEO': 'Search', 'GEO / AI visibility': 'AI answers', 'Web organic search': 'Website', 'App & users': 'App'};
const metrics = D.metrics.map(m => ({...m, kind: 'metric', id: m.k}));
const countries = D.countries.map(c => ({...c, geo: c.id, kind: 'country', id: c.c, name: c.n}));
const KW = D.kw, keywords = [];
{ const seen = {}; for (const [part, list] of [['own', KW.own], ['rank', KW.rank], ['opps', KW.opps]]) KW[part] = list.map(x => { if (seen[x.q]) return Object.assign(seen[x.q], x); const k = {...x, kind: 'keyword', id: 'kw:' + x.q, name: x.q, own: part === 'own'}; keywords.push(seen[x.q] = k); return k; }); }
const byId = Object.fromEntries([...metrics, ...countries, ...keywords].map(x => [x.id, x]));
const place = x => '#' + Math.round(x.p), pageName = u => u === '/' ? 'the home page' : 'bumpy.app' + u;
const fmt = (m, v) => v == null ? '—' : m.unit === 'pct' ? trim(v, 2) + '%' : m.unit === 'seconds' ? `${Math.floor(v / 60)}m ${String(Math.round(v % 60)).padStart(2, '0')}s` : m.unit === 'rating' ? v.toFixed(1) + '★' : m.unit === 'decimal' ? trim(v, 2) : m.unit === 'score' ? trim(v, 1) : v >= 1e6 ? trim(v / 1e6, 2) + 'M' : comma(v);
const gap = (m, g) => m.unit === 'pct' ? trim(g, 2) + ' points' : m.unit === 'seconds' ? Math.ceil(g) + ' seconds' : m.unit === 'rating' ? trim(g, 1) + '★' : m.unit === 'count' ? (g >= 1e6 ? trim(g / 1e6, 2) + 'M' : comma(Math.ceil(g))) : trim(g, 2);
const goalOf = (m, i) => m.g[quarter(i)];
const share = (m, i) => m.v[i] == null ? null : m.v[i] / goalOf(m, i);
const status = (m, i) => { const p = share(m, i); return p == null ? 'none' : p >= 1 ? 'met' : p >= .9 ? 'close' : 'behind'; };
const tally = i => metrics.reduce((o, m) => (o[status(m, i)]++, o.all++, o), {met: 0, close: 0, behind: 0, none: 0, all: 0});
// Before October only the largest markets were recorded, so a missing country is unknown there and zero later.
const SRC = {
  ga: {name: 'Website visits, GA4', one: 'visits', line: 'visits from organic search', max: 13500, from: `Google Analytics 4, ${D.live.ga}`, note: 'Measured by Google Analytics: website sessions that came from organic search. The apps aren’t included.'},
  gsc: {name: 'Google clicks, Search Console', one: 'clicks', line: 'clicks from Google Search', max: 7500, from: `Search Console, ${D.live.gsc}`, note: 'Measured by Google Search Console: clicks from Google results to bumpy.app.'},
  sem: {name: 'Estimates, Semrush', one: 'estimated visits', line: 'estimated visits', max: 14000, from: `Semrush, ${D.live.sem}`, note: 'Semrush works these out from rankings and search volumes. They are not measured visits.'}
};
let src = 'ga';
// each source starts in a different month; the goals start with the first quarter that has them
const G0 = Math.max(0, MS.indexOf('2026-06')), FROM = {ga: D.totals.ga.findIndex(v => v != null), gsc: D.totals.gsc.findIndex(v => v != null), sem: metrics.find(m => m.id === 'est_traffic_ww').v.findIndex(v => v != null)};
const first = () => scene === 'goals' ? G0 : FROM[src];
const val = (c, i, s) => { if (s !== 'sem') return c[s][i]; const r = c.v[MS[i]]; return r ? r[0] + r[1] : D.coverage[MS[i]] === 'all' ? 0 : null; };
const visits = (c, i) => val(c, i, src);
const hidden = i => src === 'sem' && D.coverage[MS[i]] !== 'all';
const world = i => src === 'sem' ? byId.est_traffic_ww.v[i] : D.totals[src][i];
const partial = i => D.live.partial && i === LAST && src !== 'sem';
const span = i => partial(i) ? `the 28 days ${SRC[src].from.split(', ')[1].replace(/^.* to /, 'to ')}` : full(i);
const total = i => countries.reduce((s, c) => s + (visits(c, i) || 0), 0);
const ranked = i => countries.filter(c => visits(c, i) > 0).sort((a, b) => visits(b, i) - visits(a, i));
const placed = i => src === 'sem' ? 1 : total(i) / world(i);
const listed = i => countries.filter(c => visits(c, i) > 0).length;
const TOUR = makeTour({m: k => ({v: byId[k].v, goal: byId[k].g['2026Q4']}), c: (k, i, s) => val(byId[k], (i + N) % N, s), tot: D.totals, months: MS, f: (k, v) => fmt(byId[k], v), pct: k => Math.round(share(byId[k], LAST) * 100), count: tally(LAST), kw: KW});
const land = topojson.feature(W, W.objects.land), borders = topojson.mesh(W, W.objects.countries, (a, b) => a !== b), shapes = {};
topojson.feature(W, W.objects.countries).features.forEach(f => shapes[f.id] = f);
const grid = d3.geoGraticule10();

/* ---------- state ---------- */
const cv = $('view'), g = cv.getContext('2d');
let w = 0, h = 0, dpr = 1, scene = 'world', mix = 0, month = LAST, mf = LAST, stop = 0, tab = 'tour', sel = null, focus = [], anim = null, dirty = true, playing = 0, auto = false, voice = false, autoT = 0, showAll = false, menu = true, kwView = 'rank', kwAll = false;
const cam = {world: {x: 20, y: 18, k: 1}, goals: {x: 0, y: 0, k: 1}};
const phone = () => w < 620;
const centre = () => phone() ? [w / 2, h / 2 + 12] : [w > 760 ? w * .56 : w / 2, h / 2 + (scene === 'goals' ? 8 : 4)];
const globeR = () => Math.min(w * (phone() ? .4 : .37), h * (phone() ? .36 : .42)), discR = () => Math.min(w * .27, h * .298);
const proj = d3.geoOrthographic().clipAngle(90).precision(.4), path = d3.geoPath(proj, g);
let hot = [];

/* ---------- goals layout: distance from the middle is progress, direction is the area ---------- */
const SECT = (() => { let a = -Math.PI / 2; return AREAS.map(n => { const c = metrics.filter(m => m.area === n).length, span = c / metrics.length * TAU, s = {n, a, b: a + span}; a += span; return s; }); })();
const radius = p => p >= 1 ? lerp(.88, .5, clamp((p - 1) / .8, 0, 1)) : 1.12 + clamp((1 - p) / .5, 0, 1) * .46;
const layout = MS.map((_, i) => {
  const P = {}; if (i < G0) return P;
  SECT.forEach(s => { const list = metrics.filter(m => m.area === s.n); list.forEach((m, j) => { const p = share(m, i); if (p == null) return; const a = lerp(s.a, s.b, (j + .5) / list.length), r = radius(p); P[m.id] = {a, r, s, x: Math.cos(a) * r, y: Math.sin(a) * r}; }); });
  const all = Object.values(P);
  for (let n = 0; n < 160; n++) for (const p of all) {
    for (const q of all) { if (p === q) continue; const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || .01; if (d < .17) { const f = (.17 - d) / d * .3; p.x += dx * f; p.y += dy * f; q.x -= dx * f; q.y -= dy * f; } }
    // only the direction may move; the distance is the data
    let a = Math.atan2(p.y, p.x); while (a < p.s.a) a += TAU; while (a > p.s.a + TAU) a -= TAU;
    const pad = .07; a = a > p.s.b - pad ? (a - p.s.b > (TAU - (p.s.b - p.s.a)) / 2 ? p.s.a + pad : p.s.b - pad) : Math.max(a, p.s.a + pad);
    p.x = Math.cos(a) * p.r; p.y = Math.sin(a) * p.r;
  }
  return P;
});
const spot = (m, f) => { const i = Math.floor(f), t = f - i, A = layout[i][m.id], B = layout[Math.min(LAST, i + 1)][m.id]; return !A && !B ? null : !A ? (t > .5 ? B : null) : !B || !t ? A : {x: lerp(A.x, B.x, t), y: lerp(A.y, B.y, t)}; };
const flow = (c, f) => { const i = Math.floor(f), t = f - i; return lerp(visits(c, i) || 0, visits(c, Math.min(LAST, i + 1)) || 0, t); };

/* ---------- drawing ---------- */
function dot(c, x, y, r, s, ring) {
  c.beginPath(); c.arc(x, y, r + 2, 0, TAU); c.fillStyle = ring || '#fff'; c.fill();
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = COLORS[s]; c.fill();
  c.strokeStyle = c.fillStyle = '#151515'; c.lineWidth = Math.max(1.6, r * .2); c.lineCap = c.lineJoin = 'round'; c.beginPath();
  if (s === 'met') { c.moveTo(x - r * .42, y + r * .02); c.lineTo(x - r * .1, y + r * .36); c.lineTo(x + r * .44, y - r * .34); c.stroke(); }
  else if (s === 'close') { c.arc(x, y, r * .5, 0, TAU); c.stroke(); c.beginPath(); c.arc(x, y, r * .5, -Math.PI / 2, Math.PI / 2); c.fill(); }
  else if (s === 'behind') { c.moveTo(x, y - r * .46); c.lineTo(x, y + r * .1); c.stroke(); c.beginPath(); c.arc(x, y + r * .45, Math.max(1, r * .13), 0, TAU); c.fill(); }
}
const font = (s, wt = 700) => g.font = `${wt} ${s}px "Open Sans",system-ui,sans-serif`;
let boxes = [], fixed = [];
const measure = () => { const o = cv.getBoundingClientRect(); fixed = ['header img', 'h1', '#sub', '.seg', '#legend', '#zoom'].map(q => $('stage').querySelector(q).getBoundingClientRect()).filter(q => q.width > 2).map(q => [q.left - o.left - 6, q.top - o.top - 4, q.width + 12, q.height + 8]); dirty = true; };
function label(x, y, r, a, b, halo, prefer) {
  font(phone() ? 13 : 14); const wa = g.measureText(a).width; font(phone() ? 13 : 14, 400); const wb = b ? g.measureText(' ' + b).width : 0, W = wa + wb, H = 17, G = r + 7;
  const sides = {r: [x + G, y - H / 2], l: [x - G - W, y - H / 2], t: [x - W / 2, y - G - H + 3], b: [x - W / 2, y + G - 3]};
  const order = prefer === 'l' ? 'ltbr' : prefer === 'r' ? 'rtbl' : 'rltb';
  for (const k of order) {
    const [X, Y] = sides[k]; if (X < 8 || Y < 6 || X + W > w - 8 || Y + H > h - 6) continue;
    if (boxes.some(q => X < q[0] + q[2] && X + W > q[0] && Y < q[1] + q[3] && Y + H > q[1])) continue;
    boxes.push([X - 3, Y, W + 6, H]); g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#ffffffd9';
    const yy = Y + H / 2 + 1; g.fillStyle = '#151515'; font(phone() ? 13 : 14); if (halo) g.strokeText(a, X, yy); g.fillText(a, X, yy); if (b) { font(phone() ? 13 : 14, 400); if (halo) g.strokeText(' ' + b, X + wa, yy); g.fillText(' ' + b, X + wa, yy); }
    return true;
  }
}
const size = (v, R) => v > 0 ? Math.max(2, Math.sqrt(v / SRC[src].max) * R * .125) : 0;
function drawWorld(al) {
  const c = cam.world, [cx, cy] = centre(), R = globeR() * c.k, lens = globeR() * Math.min(1, c.k); proj.translate([cx, cy]).scale(R).rotate([-c.x, -c.y]); g.globalAlpha = al; g.save(); g.beginPath(); g.arc(cx, cy, lens, 0, TAU); g.clip();
  const s = g.createRadialGradient(cx - R * .35, cy - R * .4, R * .2, cx, cy, R); s.addColorStop(0, '#fff'); s.addColorStop(.72, '#fff'); s.addColorStop(1, '#e9f7fa');
  g.beginPath(); path({type: 'Sphere'}); g.fillStyle = s; g.fill();
  g.beginPath(); path(grid); g.strokeStyle = '#eef6f8'; g.lineWidth = 1; g.stroke();
  g.beginPath(); path(land); g.fillStyle = '#c9ecef'; g.fill();
  const on = [...focus, sel?.kind === 'country' ? sel.id : null].map(id => byId[id]).filter(x => x?.kind === 'country');
  on.forEach(x => { if (shapes[x.geo]) { g.beginPath(); path(shapes[x.geo]); g.fillStyle = '#42CFCF'; g.fill(); } });
  g.beginPath(); path(borders); g.strokeStyle = '#fff'; g.lineWidth = Math.min(1.4, .7 * Math.sqrt(c.k)); g.stroke(); g.restore();
  const mid = [c.x, c.y], list = countries.map(x => ({x, v: flow(x, mf)})).filter(q => q.v > 0 && d3.geoDistance(q.x.p, mid) < 1.5).sort((a, b) => b.v - a.v);
  const Rs = globeR() * Math.pow(c.k, .62);
  list.forEach(q => { const [x, y] = proj(q.x.p); q.X = x; q.Y = y; q.r = size(q.v, Rs); q.on = on.includes(q.x); if (q.off = Math.hypot(x - cx, y - cy) + (c.k > 1.01 ? q.r : 0) > lens + 1) return;
    g.beginPath(); g.arc(x, y, q.r + 1.5, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(x, y, q.r, 0, TAU); g.fillStyle = q.on ? '#FBDE66' : '#1f86b0'; g.fill();
    if (q.on) { g.lineWidth = 2; g.strokeStyle = '#151515'; g.stroke(); }
    if (al > .6) { hot.push([x, y, q.r, q.x]); if (q.r > 6) boxes.push([x - q.r * .7, y - q.r * .7, q.r * 1.4, q.r * 1.4]); } });
  const max = phone() ? 5 : 11; let n = 0;
  [...list.filter(q => q.on), ...list.filter(q => !q.on)].forEach(q => { if (!q.on && n >= max * Math.sqrt(c.k)) return; if (q.off) return; if (!q.on && d3.geoDistance(q.x.p, mid) > 1.25) return; if (label(q.X, q.Y, q.r, q.x.name, comma(q.v), Math.hypot(q.X - cx, q.Y - cy) < lens * .8)) n++; });
}
function drawGoals(al) {
  const c = cam.goals, [cx, cy] = centre(), R = discR() * c.k, ox = cx - c.x * R, oy = cy - c.y * R; g.globalAlpha = al;
  [[.9, '90%'], [.7, '70%'], [.5, '50%']].forEach(([p, t]) => { const r = R * radius(p); g.beginPath(); g.arc(ox, oy, r, 0, TAU); g.strokeStyle = '#ffffff80'; g.lineWidth = 1.2; g.stroke(); });
  g.beginPath(); g.arc(ox, oy, R, 0, TAU); g.fillStyle = '#fff'; g.fill();
  SECT.forEach(s => { [[.36, 1, '#e9eef0'], [1, 1.62, '#ffffff66']].forEach(([a, b, col]) => { g.beginPath(); g.moveTo(ox + Math.cos(s.a) * R * a, oy + Math.sin(s.a) * R * a); g.lineTo(ox + Math.cos(s.a) * R * b, oy + Math.sin(s.a) * R * b); g.strokeStyle = col; g.lineWidth = 1.2; g.stroke(); }); });
  const t = tally(month), big = clamp(R * .3, 26, 84); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#151515'; font(big, 800); g.fillText(t.met, ox, oy - big * .16); font(clamp(R * .062, 13, 18), 600); g.fillText(`of ${t.all} at goal`, ox, oy + big * .52);
  boxes.push([ox - R * .3, oy - R * .22, R * .6, R * .44]);
  const base = clamp(discR() * .042, phone() ? 5.5 : 8, 12) * Math.pow(c.k, .5), list = metrics.map(m => ({m, p: spot(m, mf)})).filter(q => q.p);
  list.forEach(q => { q.X = ox + q.p.x * R; q.Y = oy + q.p.y * R; q.on = focus.includes(q.m.id) || sel === q.m; q.r = base * (q.on ? 1.25 : 1); q.s = status(q.m, Math.round(mf)); });
  list.sort((a, b) => a.on - b.on).forEach(q => { const r = q.r, s = q.s; if (q.on) { g.beginPath(); g.arc(q.X, q.Y, r + 5, 0, TAU); g.fillStyle = '#151515'; g.fill(); } dot(g, q.X, q.Y, r, s === 'none' ? 'behind' : s); if (al > .6) { hot.push([q.X, q.Y, r, q.m]); boxes.push([q.X - r, q.Y - r, r * 2, r * 2]); } });
  list.filter(q => q.on).forEach(q => label(q.X, q.Y, q.r + 4, q.m.name, fmt(q.m, q.m.v[month]), false, q.p.x < 0 ? 'l' : 'r'));
  if (c.k <= 1.3) SECT.forEach(s => { const a = (s.a + s.b) / 2, n = AREA[s.n].toUpperCase(); font(14, 800); g.textBaseline = 'middle'; g.textAlign = 'left'; const W = g.measureText(n).width; for (const [f, da] of [[1.7, 0], [1.7, .18], [1.7, -.18], [1.7, .4], [1.7, -.4], [1.4, .2], [1.4, -.2], [1.4, .5], [1.4, -.5]]) { const x = ox + Math.cos(a + da) * R * f, X = clamp(x + (Math.cos(a + da) > 0 ? 0 : -W), 8, w - W - 8), Y = clamp(oy + Math.sin(a + da) * R * f, 14, h - 14), b = [X - 4, Y - 10, W + 8, 20]; if (boxes.some(q => b[0] < q[0] + q[2] && b[0] + b[2] > q[0] && b[1] < q[1] + q[3] && b[1] + b[3] > q[1])) continue; g.fillStyle = '#151515'; g.fillText(n, X, Y); boxes.push(b); break; } });
  if (!phone() && c.k < 1.3) [[.9, '90%'], [.7, '70%'], [.5, '50%']].forEach(([p, t]) => { const a = SECT[3].a, r = R * radius(p), x = ox + Math.cos(a) * r, y = oy + Math.sin(a) * r; if (boxes.some(q => x - 15 < q[0] + q[2] && x + 15 > q[0] && y - 8 < q[1] + q[3] && y + 8 > q[1])) return; font(13, 600); g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#48c0d1'; g.strokeText(t, x, y); g.fillStyle = '#151515'; g.fillText(t, x, y); boxes.push([x - 16, y - 9, 32, 18]); });
  const rest = focus.length || sel ? [] : list.filter(q => !q.on); let n = 0;
  if (!phone() || c.k > 1.4) (c.k > 1.4 ? list.filter(q => !q.on) : rest).sort((a, b) => (a.p.x ** 2 + a.p.y ** 2 < 1) - (b.p.x ** 2 + b.p.y ** 2 < 1) || b.m.head - a.m.head).forEach(q => { if (q.X > 0 && q.X < w && q.Y > 0 && q.Y < h) label(q.X, q.Y, q.r, q.m.name, '', false, q.p.x < 0 ? 'l' : 'r'); });
}
function frame(t) {
  $('stage').classList.toggle('near', scene === 'goals' && cam.goals.k > 1.05);
  if (anim) { const p = anim.d ? clamp((t - anim.t) / anim.d, 0, 1) : 1, e = p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2; anim.f(e); dirty = true; if (p === 1) anim = null; }
  const target = scene === 'goals' ? 1 : 0; if (mix !== target) { mix = calm.matches ? target : clamp(mix + Math.sign(target - mix) * .055, 0, 1); dirty = true; }
  if (mf !== month) { const d = month - mf; mf = calm.matches || Math.abs(d) < .004 ? month : mf + Math.sign(d) * Math.min(Math.abs(d), Math.max(.012, Math.abs(d) * .1)); dirty = true; }
  if (dirty && w) { dirty = false; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, w, h); hot = []; boxes = [...fixed]; if (mix < 1) drawWorld(mix ? clamp(1 - mix * 1.7, 0, 1) : 1); if (mix > 0) { boxes = [...fixed]; drawGoals(mix < 1 ? clamp(mix * 1.7 - .7, 0, 1) : 1); } }
  requestAnimationFrame(frame);
}
function fly(to, ms = 1500) {
  const c = cam[scene], a = {...c}, b = {x: to[0], y: to[1], k: to[2]};
  if (scene === 'world') while (Math.abs(b.x - a.x) > 180) b.x += b.x < a.x ? 360 : -360;
  if (mix !== (scene === 'goals' ? 1 : 0)) Object.assign(c, b), anim = null, dirty = true;
  else anim = {t: performance.now(), d: calm.matches ? 0 : ms, f: e => { const far = scene === 'world' ? Math.min(1, Math.hypot(b.x - a.x, b.y - a.y) / 90) : 0; c.x = lerp(a.x, b.x, e); c.y = lerp(a.y, b.y, e); c.k = lerp(a.k, b.k, e) * (1 - Math.sin(e * Math.PI) * .28 * far); }};
}
const whole = [0, 0, 1];
const home = () => scene === 'world' ? [20, 18, 1] : [0, 0, 1];

/* ---------- panel ---------- */
const icon = (s, r = 8) => `<canvas class="ico" data-s="${s}" width="${(r + 2) * 4}" height="${(r + 2) * 4}" style="width:${(r + 2) * 2}px;height:${(r + 2) * 2}px" aria-hidden="true"></canvas>`;
function icons(el) { el.querySelectorAll('.ico').forEach(c => { const x = c.getContext('2d'), n = c.width / 2; x.setTransform(2, 0, 0, 2, 0, 0); if (c.dataset.s === 'dot') { x.beginPath(); x.arc(n / 2, n / 2, n / 2 - 2, 0, TAU); x.fillStyle = '#1f86b0'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#fff'; x.stroke(); } else dot(x, n / 2, n / 2, n / 2 - 2, c.dataset.s); }); }
const daily = (c, i) => { const a = visits(c, i - 1), b = visits(c, i); if (src === 'ga' && Math.abs(placed(i) - placed(i - 1)) > .05) return null; if (src === 'sem' || !a || !b) return change(a, b); const t = change(a / D.days[i - 1], b / D.days[i]); return t && t !== 'No change' ? `Per day, that’s ${t.toLowerCase()}` : t; };
function change(a, b, m) { if (a == null || b == null) return null; const d = b - a; if (!d) return 'No change'; const up = d > 0 ? 'Up' : 'Down'; if (m && m.unit !== 'count') return `${up} ${gap(m, Math.abs(d))}`; if (!a) return 'New this month'; const p = Math.abs(d / a) * 100; return `${up} ${p < 10 ? trim(p, 1) : comma(p)}%`; }
const year = i => MS[i].slice(0, 4), tick = i => MS[i].endsWith('-01') ? year(i) : short(i);
function chart(vals, goals, f, name) {
  const from = Math.max(0, vals.findIndex(v => v != null)), n = N - from, many = n > 10, at = [...vals.keys()].slice(from), gs = goals ? at.filter(i => i >= G0) : [];
  const W = 340, H = 150, L = 26, R = 26, T = 30, B = 26, have = vals.filter(v => v != null), top = gs.map(i => goals[i]), hi = Math.max(...have, ...top) || 1, lo = goals ? Math.min(...have, ...top) : 0, pad = (hi - lo) * .12 || hi * .1, y0 = goals ? Math.max(0, lo - pad) : 0;
  const st = (W - L - R) / Math.max(1, n - 1), X = i => L + (i - from) * st, Y = v => T + (1 - (v - y0) / (hi + (goals ? pad : 0) - y0)) * (H - T - B); let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(name)}: ${at.map(i => `${full(i)} ${vals[i] == null ? 'not recorded' : f(vals[i])}`).join(', ')}">`;
  s += `<path d="M${L} ${H - B}H${W - R}" stroke="#ddd"/>`;
  if (gs.length) { let d = ''; gs.forEach((i, j) => { const a = j ? X(i) - st / 2 : X(i), b = i < LAST ? X(i) + st / 2 : X(i); d += `${j && goals[i - 1] === goals[i] ? '' : 'M' + a + ' ' + Y(goals[i])}H${b}`; }); s += `<path d="${d}" fill="none" stroke="#151515" stroke-width="1.5" stroke-dasharray="4 4"/>`; }
  let d = '', pen = 0; at.forEach(i => { const v = vals[i]; if (v == null) return pen = 0; d += (pen ? 'L' : 'M') + X(i) + ' ' + Y(v); pen = 1; }); s += `<path d="${d}" fill="none" stroke="#1f86b0" stroke-width="2.5" stroke-linejoin="round"/>`;
  at.forEach(i => { const v = vals[i], me = i === month, near = Math.abs(i - month) * st < 34;
    if (me || !many || ((+MS[i].slice(5) - 1) % (n > 18 ? 6 : 3) === 0 && !near)) s += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle"${me ? ' class="v"' : ''}>${me ? short(i) : many ? tick(i) : short(i)}</text>`;
    if (v == null) return; s += `<circle cx="${X(i)}" cy="${Y(v)}" r="${me ? 6 : many ? 2.5 : 4}" fill="${me ? '#151515' : '#1f86b0'}" stroke="#F3F3F3" stroke-width="${many && !me ? 0 : 2}"><title>${full(i)}: ${esc(f(v))}</title></circle>`; if (me || (i === from && (month - from) * st > 90)) s += `<text class="v" x="${clamp(X(i), 28, W - 30)}" y="${Y(v) - 12}" text-anchor="middle">${esc(f(v))}</text>`; });
  return s + '</svg>';
}
function shift(x) { if (!x.was) return ''; const d = x.was[1] - x.p; return Math.abs(d) < .3 ? 'About the same as the 28 days before.' : `${d > 0 ? 'Up' : 'Down'} from ${trim(x.was[1], 1)} in the 28 days before.`; }
function keywordCard(x, back) {
  const at = (x.at || []).filter(([c]) => byId[c]);
  return `<p class="cap">${x.g ? 'Opportunity' : 'Ranking now'}${x.l ? `, ${x.l}` : ''}</p><h2>${esc(x.name)}</h2><div><span class="big">${place(x)}</span><p>${x.g === 'usa' ? 'in Google in the USA.' : `in Google on average (${trim(x.p, 1)}). ${shift(x)}`}</p></div>` +
    (x.i ? `<div class="nums"><div class="box"><b>${comma(x.i)}</b><span>times seen</span></div><div class="box"><b>${comma(x.c)}</b><span>clicks</span></div></div>` : '') +
    (x.do ? `<div class="box do"><h3>What to do next</h3><p>${esc(x.do)}</p>${x.more ? `<p class="fine">Worth about ${comma(x.more)} more clicks every 28 days, if it is clicked as often as Bumpy’s top 3 dating searches.</p>` : ''}</div>` : '') +
    (x.us ? `<p>In the USA, people search this about ${comma(x.us[0])} times a month. Difficulty is ${x.us[1]} out of 100${x.us[1] < 30 ? ', which is easy' : x.us[1] < 50 ? ', which is medium' : ', which is hard'}.</p>` : '') +
    (x.u ? `<p>The page that ranks is <a href="https://bumpy.app${esc(x.u)}" target="_blank" rel="noopener">${esc(pageName(x.u))}</a>.</p>` : '') +
    (at.length ? `<div class="box list srcs"><h3>Seen most in</h3>${at.map(([c, i]) => go(c, `${esc(byId[c].name)}<span>${comma(i)} times</span>`)).join('')}</div>` : '') +
    `<p class="fine">Source: ${x.g === 'usa' ? `Semrush, ${KW.us}` : `Search Console, ${KW.w}${x.us ? `. USA searches from Semrush, ${KW.us}` : ''}`}.</p>${back}`;
}
const inCountry = id => keywords.filter(k => !k.own).map(k => [k, k.at?.find(q => q[0] === id)]).filter(q => q[1]).sort((a, b) => b[1][1] - a[1][1]).slice(0, 5);
function cardHtml(x) {
  const back = `<button data-close>${tab === 'tour' ? 'Back to the tour' : 'Back to the list'}</button>`;
  if (x.kind === 'keyword') return keywordCard(x, back);
  if (x.kind === 'country') {
    const words = inCountry(x.id);
    const v = visits(x, month), S = SRC[src], r = x.v[MS[month]], rk = ranked(month).indexOf(x) + 1, ch = month > first() ? daily(x, month) : null, kw = month && x.v[MS[month - 1]]?.[2];
    return `<p class="cap">Country</p><h2>${esc(x.name)}</h2>` + (v == null ? `<div class="box"><p>Semrush’s records for ${esc(x.name)} start in October 2026.</p></div>` : `<div><span class="big">${comma(v)}</span><p>${S.line} in ${span(month)}${ch ? `. ${ch} from ${long(month - 1)}.` : ''}</p></div>
      <div class="nums"><div class="box"><b>${rk ? '#' + rk : '—'}</b><span>of ${listed(month)} countries</span></div><div class="box"><b>${v && v / total(month) < .001 ? 'Under 0.1' : trim(v / total(month) * 100, 1)}%</b><span>of all ${S.one} placed on the map</span></div></div>`) +
      `<div class="box">${chart(MS.map((_, i) => visits(x, i)), null, comma, `${S.name} by month in ${x.name}`)}${partial(LAST) ? `<span class="fine">${long(LAST)} covers 28 days.${src === 'ga' ? ' Before May 2026, some visits have no country attached and aren’t counted here.' : ''}</span>` : ''}</div>
      <div class="box list srcs"><h3>${full(month)}, three ways</h3>${Object.keys(SRC).map(k => { const q = val(x, month, k); return `<button data-src="${k}"${k === src ? ' aria-current="true"' : ''}>${SRC[k].name}<span>${q != null ? comma(q) : month < FROM[k] ? `From ${short(FROM[k])} ${year(FROM[k])}` : 'Not recorded'}</span></button>`; }).join('')}</div>` +
      (r ? `<p>Semrush sees ${comma(r[0])} on desktop and ${comma(r[1])} on mobile. Bumpy ranks for ${comma(r[2])} desktop keyword${r[2] === 1 ? '' : 's'} here${kw ? `, compared with ${comma(kw)} in ${long(month - 1)}` : ''}.</p>` : '') +
      (words.length ? `<div class="box list srcs"><h3>What people search here</h3>${words.map(([k, q]) => go(k.id, `${esc(k.name)}<span>seen ${comma(q[1])} times</span>`)).join('')}</div>` : '') + `<p class="fine">${S.note}</p>${back}`;
  }
  const v = x.v[month], q = goalOf(x, month), s = status(x, month), p = share(x, month), ch = month > first() ? change(x.v[month - 1], v, x) : null, qn = quarter(month).slice(4);
  return `<p class="cap">${esc(AREA[x.area])}</p><h2>${esc(x.name)}</h2><p>${esc(x.what)}</p>` + (v == null ? `<div class="box"><p>There is no figure for ${long(month)}.</p></div>` : `<div><span class="big">${esc(fmt(x, v))}</span><p>in ${full(month)}${ch ? `. ${ch} from ${long(month - 1)}.` : ''}</p></div>
    <div class="box"><span class="status">${icon(s)}${WORDS[s]}: ${Math.round(p * 100)}% of the ${qn} goal</span><div class="bar"><i style="width:${Math.min(100, p * 100)}%"></i></div><span class="fine">${s === 'met' ? `The goal was ${esc(fmt(x, q))}.` : `${esc(gap(x, q - v))} to go to reach ${esc(fmt(x, q))}.`}</span></div>`) +
    `<div class="box">${chart(x.v, MS.map((_, i) => goalOf(x, i)), y => fmt(x, y), x.name + ' by month')}<span class="fine">Dashed line: the goal for that quarter.</span></div><div><h3>What moves it</h3><p>${esc(x.lever)}</p></div>${x.note ? `<p class="fine">${esc(x.note)}</p>` : ''}<p class="fine">Source: ${esc(x.tool)}.</p>${back}`;
}
function renderCard() { const c = $('card'); c.hidden = !sel; if (sel) { c.innerHTML = cardHtml(sel); icons(c); wire(c); c.querySelectorAll('[data-src]').forEach(b => b.onclick = () => { const k = b.dataset.src; setSrc(k); $('card').querySelector(`[data-src="${k}"]`)?.focus({preventScroll: true}); }); c.querySelector('[data-close]').onclick = () => { const id = sel.id; choose(null); $('body').querySelector(`section:not([hidden]) [data-go="${CSS.escape(id)}"]`)?.focus(); }; } $('tour').hidden = !!sel || tab !== 'tour'; $('explore').hidden = !!sel || tab !== 'explore'; $('keywords').hidden = !!sel || tab !== 'keywords'; $('start').hidden = !(menu && tab === 'tour' && !sel); $('about').hidden = !!sel || tab !== 'about'; }
const go = (id, h) => `<button data-go="${esc(id)}">${h}</button>`;
function wire(el) { el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => choose(byId[b.dataset.go], true)); }
const GROUPS = [['world', 'Around the world'], ['goals', 'Closer to our goals']];
function renderMenu() {
  const el = $('tour');
  el.innerHTML = `<h2>Take the tour</h2><p>See where people find Bumpy and how close our goals are, one stop at a time.</p>
    <button id="begin" class="main big-go">Start the tour<span>${TOUR.length} stops</span></button>
    <p class="or">Or tap any stop to go straight there</p>` + GROUPS.map(([s, name]) => `<div class="picks"><h3>${name}</h3>${TOUR.map((t, i) => t.scene === s ? `<button data-stop="${i}"><b>${i + 1}</b><span>${esc(t.title)}</span><i aria-hidden="true">›</i></button>` : '').join('')}</div>`).join('');
  $('begin').onclick = () => { goStop(0); $('next')?.focus({preventScroll: true}); };
  el.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => { goStop(+b.dataset.stop); $('next')?.focus({preventScroll: true}); });
}
function openMenu() { menu = true; stop = 0; sel = null; focus = []; stopPlay(); clearTimeout(autoT); try { speechSynthesis.cancel(); } catch {} setSrc('ga'); setMonth(LAST); setScene('world', true); fly(home()); tabTo('tour', true); renderTour(); renderCard(); $('body').scrollTop = 0; dirty = true; }
function renderTour() {
  if (menu) return renderMenu();
  const s = TOUR[stop], el = $('tour'), last = stop === TOUR.length - 1;
  el.innerHTML = `<div class="where"><button id="all">All stops</button><span>Stop ${stop + 1} of ${TOUR.length}</span></div><div class="trail" aria-hidden="true">${TOUR.map((_, i) => `<i${i <= stop ? ' class="on"' : ''}></i>`).join('')}</div><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p>` + (s.nums ? `<div class="nums">${s.nums.map(([a, b]) => `<div class="box"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>` : '') + (s.list ? `<div class="box">${s.list.map((t, i) => `<p><b>${i + 1}.</b> ${esc(t)}</p>`).join('')}</div>` : '') + (s.more ? `<p>${esc(s.more)}</p>` : '') +
    ((s.links || s.pick).length ? `<div class="links">${(s.links || s.pick).map(id => go(id, esc(byId[id].name))).join('')}</div>` : '') + (s.kw ? `<button id="tokw">${s.kw === 'rank' ? 'See all ranking keywords' : 'See all opportunities'}</button>` : '') + (s.play ? '<button id="grow">Watch the months go by</button>' : '') +
    `<div class="step"><button id="next" class="main big-go">${last ? 'See all stops' : `Next<span>${esc(TOUR[stop + 1].title)}</span>`}</button>${stop ? '<button id="prev">Back</button>' : ''}</div>
    <div class="opts"><label><input type="checkbox" id="auto"${auto ? ' checked' : ''}>Move on automatically</label>${window.speechSynthesis ? `<label><input type="checkbox" id="voice"${voice ? ' checked' : ''}>Read aloud</label>` : ''}</div>`;
  wire(el); const step = d => { goStop(stop + d); $('next').focus({preventScroll: true}); };
  if (s.play) $('grow').onclick = () => $('play').click();
  if (s.kw) $('tokw').onclick = () => openKeywords(s.kw);
  $('all').onclick = () => { openMenu(); $('begin').focus({preventScroll: true}); };
  $('next').onclick = () => last ? $('all').click() : step(1); if (stop) $('prev').onclick = () => step(-1);
  $('auto').onchange = e => { auto = e.target.checked; tell(); }; if ($('voice')) $('voice').onchange = e => { voice = e.target.checked; tell(); };
}
function tell() {
  clearTimeout(autoT); try { speechSynthesis.cancel(); } catch {}
  const s = TOUR[stop], words = [s.title + '.', s.text, ...(s.list || []), s.more || ''].join(' '), next = () => { if (auto && stop < TOUR.length - 1 && !sel && tab === 'tour') goStop(stop + 1); };
  if (voice && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(words), at = stop; u.lang = 'en'; u.onend = () => { if (stop === at) autoT = setTimeout(next, 1200); }; speechSynthesis.speak(u); }
  else if (auto) autoT = setTimeout(next, 3500 + words.length * 55);
}
function goStop(i) { menu = false; stop = i; const s = TOUR[i]; sel = null; stopPlay(); setSrc(s.src || 'ga'); setMonth(LAST); setScene(s.scene, true); focus = s.pick; tabTo('tour', true); fly(s.at ? (phone() && s.scene === 'world' && s.at[2] > 1 ? [s.at[0], s.at[1], s.at[2] * .92] : s.at) : whole); renderTour(); renderCard(); $('body').scrollTop = 0; tell(); }
function renderExplore() {
  const el = $('explore'); let s;
  if (scene === 'world') { const r = ranked(month), hid = hidden(month); s = `<h2>${full(month)}, by country</h2><p>${placed(month) < .96 ? `${comma(world(month))} ${SRC[src].line}. ${comma(total(month))} of them are placed on the map, across ${r.length} countries` : `${comma(total(month))} ${SRC[src].line} across ${r.length} countries`}${partial(month) ? `, in ${span(month)}` : ''}.${hid ? ' Only the largest markets were recorded this month.' : ''}</p><div class="list">${r.slice(0, showAll ? 999 : 15).map((c, i) => go(c.id, `${i + 1}. ${esc(c.name)}<span>${comma(visits(c, month))}</span>`)).join('')}</div>${r.length > 15 ? `<button id="more">${showAll ? 'Show the top 15' : `Show all ${r.length}`}</button>` : ''}`; }
  else { const t = tally(month), qn = quarter(month).slice(4); s = `<h2>${full(month)}, by goal</h2><p>${t.met} of ${t.all} metrics at their ${qn} goal, ${t.close} close and ${t.behind} behind.${t.none ? ` ${t.none} had no figure yet.` : ''}</p>${AREAS.map(a => `<div class="list"><h3>${AREA[a]}</h3>${metrics.filter(m => m.area === a).sort((x, y) => (share(x, month) ?? 9) - (share(y, month) ?? 9)).map(m => { const st = status(m, month), p = share(m, month); return go(m.id, `${esc(m.name)}<span class="st">${p == null ? 'No data' : icon(st, 7) + `<span>${WORDS[st]}, ${p > 9.99 ? 'over 999' : Math.round(p * 100)}%</span>`}</span>`); }).join('')}</div>`).join('')}`; }
  el.innerHTML = s; wire(el); icons(el); if ($('more')) $('more').onclick = () => { showAll = !showAll; renderExplore(); };
}
const OPPS = [['near', 'Close to the top 3', 'Already on the first page. A small push brings the most clicks.'], ['two', 'Just off the first page', 'Bumpy shows up, but few people scroll that far.'], ['lang', 'In other languages', 'People abroad search in their own words.'], ['usa', 'More to win in the USA', 'Bumpy ranks for these. The number is how often people search each month.']];
function renderKeywords() {
  const el = $('keywords'), [a, b] = KW.bands, line = (x, right) => `<button data-go="${esc(x.id)}"><b>${place(x)}</b><span>${esc(x.name)}<small>${right}</small></span><i aria-hidden="true">›</i></button>`;
  const seg = `<div class="seg two" role="group" aria-label="Keyword list">${[['rank', 'Ranking now'], ['opps', 'Opportunities']].map(([k, n]) => `<button data-kw="${k}" aria-pressed="${k === kwView}">${n}</button>`).join('')}</div>`;
  el.innerHTML = `<h2>${kwView === 'rank' ? 'What Bumpy ranks for' : 'Where Bumpy can grow'}</h2>${seg}` + (kwView === 'rank'
    ? `<p>These are searches about dating and meeting people abroad, where Bumpy shows up in Google.</p><div class="nums"><div class="box"><b>${comma(a[0])}</b><span>keywords in the top 3</span></div><div class="box"><b>${comma(b[0])}</b><span>more in the top 10</span></div></div>
      <div class="picks kws"><h3>Top dating keywords</h3>${KW.rank.slice(0, kwAll ? 999 : 12).map(x => line(x, `${comma(x.c)} clicks, seen ${comma(x.i)} times`)).join('')}</div>${KW.rank.length > 12 ? `<button id="kwmore">${kwAll ? 'Show the top 12' : `Show all ${KW.rank.length}`}</button>` : ''}
      <div class="picks kws"><h3>Bumpy’s own name</h3><p class="fine">People who already know Bumpy, including common misspellings.</p>${KW.own.map(x => line(x, `${comma(x.c)} clicks`)).join('')}</div>`
    : `<p>Choose a keyword to see where people search it and what to do next.</p>` + OPPS.map(([g, h, t]) => { const l = KW.opps.filter(x => x.g === g); return l.length ? `<div class="picks kws"><h3>${h}</h3><p class="fine">${t}</p>${l.map(x => line(x, g === 'usa' ? `${comma(x.us[0])} searches a month` : `${x.l ? x.l + ', seen' : 'Seen'} ${comma(x.i)} times, ${x.c === 1 ? '1 click' : comma(x.c) + ' clicks'}`)).join('')}</div>` : ''; }).join('')) +
    `<p class="fine"># is the average place in Google. Search Console, ${KW.w}${KW.us ? `. USA searches from Semrush, ${KW.us}` : ''}.</p>`;
  wire(el); el.querySelectorAll('[data-kw]').forEach(b => b.onclick = () => { kwView = b.dataset.kw; renderKeywords(); el.querySelector(`[data-kw="${kwView}"]`).focus({preventScroll: true}); $('body').scrollTop = 0; });
  if ($('kwmore')) $('kwmore').onclick = () => { kwAll = !kwAll; renderKeywords(); };
}
function openKeywords(v) { kwView = v; if (scene !== 'world') setScene('world', true); tabTo('keywords'); $('body').scrollTop = 0; $('keywords').querySelector('[aria-pressed=true]').focus({preventScroll: true}); }
const on = `${+D.live.on.slice(8)} ${MN[D.live.on.slice(5, 7)]} ${D.live.on.slice(0, 4)}`, upd = `${+D.updated.slice(8, 10)} ${MN[D.updated.slice(5, 7)]}`;
$('about').innerHTML = `<h2>About these numbers</h2><p>The globe uses figures read straight from Google Analytics 4, Search Console and Semrush on ${on}. The Goals view also draws on your SEO &amp; GEO dashboard. It is refreshed once a week.</p><ul>
  <li><b>Where each story starts.</b> Website visits start in ${full(FROM.ga)}, when Bumpy’s website was first measured. Google clicks start in ${full(FROM.gsc)}, Semrush’s country estimates in ${full(FROM.sem)}, and the goals in ${full(G0)}.</li>
  <li><b>Three ways to count.</b> GA4 counts website visits from organic search. Search Console counts clicks from Google. Semrush estimates visits from rankings. Pick one under the globe.</li>
  <li><b>${D.live.partial ? `${long(LAST)} is the latest 28 days.` : 'Every month shown is complete.'}</b> For ${long(LAST)}, GA4 covers ${D.live.ga} and Search Console ${D.live.gsc}. Changes are compared per day, so a shorter period doesn’t look like a fall.</li>
  <li><b>GA4 visits are website visits.</b> The iOS and Android apps aren’t included. Every monthly total is complete. Before May 2026, Google Analytics attached a country to between 78% and 95% of visits, so country figures for those months count only the visits it could place.</li>
  <li><b>Read from GA4:</b> organic sessions, engagement, events and sign-ups. <b>Read from Semrush:</b> USA traffic, USA top 10 keywords and search features. All other metrics come from the dashboard, updated on ${upd}.</li>
  <li><b>Semrush country figures</b> cover the largest markets from June to September 2026, and every country from October 2026.</li>
  <li><b>Indexed pages</b> cover the whole bumpy.app domain from October 2026, and a smaller part of it before then.</li>
  <li><b>Keywords</b> come from Search Console for ${KW.w}. The place in Google is an average across every country and search. An opportunity is a search where Bumpy already shows up and could be clicked more. Its value compares it with how often people click Bumpy’s top 3 dating searches, ${KW.rate}%.</li>
  <li><b>Goals change each quarter.</b> A month is compared with its own quarter’s goal. June 2026 uses the Q3 goal, as no earlier one was set.</li></ul>
  <p>In the Goals view, distance is progress. Dots stop moving inwards at 180% of a goal and outwards at 50%, so a dot at the edge can be further along than it looks. Direction only separates the four areas.</p>
  <p class="fine">Map shapes are from Natural Earth, drawn with d3-geo. Borders are simplified.</p>`;
function tabTo(t, quiet) { tab = t; document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t)); if (t !== 'tour') { clearTimeout(autoT); try { speechSynthesis.cancel(); } catch {} } if (!quiet) { sel = null; if (t !== 'tour') focus = []; else { menu ? openMenu() : goStop(stop); return; } renderCard(); dirty = true; } if (t === 'explore') renderExplore(); if (t === 'keywords') renderKeywords(); }

/* ---------- scene, month, selection ---------- */
function setScene(s, quiet) {
  scene = s; document.querySelectorAll('[data-scene]').forEach(b => b.setAttribute('aria-pressed', b.dataset.scene === s)); dirty = true; anim = null;
  document.querySelector('h1').textContent = s === 'world' ? 'Around the world' : 'Closer to our goals'; $('sub').textContent = s === 'world' ? 'Where people find Bumpy through search' : 'How close each goal is';
  $('legend').innerHTML = s === 'world' ? `<div>${icon('dot', 9)}Bigger circle, more ${src === 'gsc' ? 'clicks' : 'visits'}</div>` : ['met', 'close', 'behind'].map(k => `<div>${icon(k, 8)}${WORDS[k]}</div>`).join(''); icons($('legend')); if (w) measure();
  renderBars(); if (!quiet) { focus = []; sel = null; if (tab === 'tour' || tab === 'keywords') tabTo('explore', true); renderCard(); if (tab === 'explore') renderExplore(); fly(home(), 700); }
}
function renderBars() {
  const wd = scene === 'world', from = first(), box = $('bars'), all = [...MS.keys()].slice(from), vals = all.map(i => wd ? world(i) : tally(i).met), hi = Math.max(...vals);
  if (month < from) { month = from; mf = Math.max(mf, from); }
  if (box.dataset.from !== String(from)) { box.dataset.from = from; box.replaceChildren(...all.map(i => { const b = document.createElement('button'); b.innerHTML = '<small></small><i></i><span></span>'; b.onclick = () => { stopPlay(); setMonth(i); }; return b; })); }
  // room for every label, for some of them, or for a strip that scrolls sideways
  const room = box.clientWidth / all.length, mode = room >= 40 ? '' : room >= 22 && innerWidth > 860 ? 'slim' : 'strip'; box.className = mode;
  [...box.children].forEach((b, j) => { const i = all[j], me = i === month, t = wd ? Math.round(vals[j] / 1000) + 'K' : vals[j], q = (+MS[i].slice(5) - 1) % 3 === 0;
    b.children[0].textContent = mode !== 'slim' || me || (!j && month - i > 2) ? t : ''; b.children[1].style.height = Math.max(3, vals[j] / hi * (innerWidth > 860 ? 34 : 20)) + 'px';
    b.children[2].textContent = me ? short(i) : mode === 'slim' && (!q || Math.abs(i - month) < 2) ? '' : all.length > 7 ? tick(i) : short(i); b.children[2].classList.toggle('yr', !me && all.length > 7 && MS[i].endsWith('-01'));
    b.title = mode ? full(i) : ''; b.setAttribute('aria-pressed', me); b.setAttribute('aria-label', `${full(i)}: ${wd ? `${comma(vals[j])} ${SRC[src].one} worldwide` : vals[j] + ' metrics at goal'}`); });
  if (mode === 'strip') { const b = box.children[month - from]; box.scrollTo({left: b.offsetLeft - box.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: calm.matches || !box.dataset.on ? 'auto' : 'smooth'}); box.dataset.on = 1; }
  $('when').textContent = full(month); $('capt').hidden = wd; $('src').hidden = !wd; $('src').value = src;
}
function setSrc(s) { if (s === src) return; src = s; dirty = true; if (scene === 'world') { renderBars(); $('legend').innerHTML = `<div>${icon('dot', 9)}Bigger circle, more ${src === 'gsc' ? 'clicks' : 'visits'}</div>`; icons($('legend')); if (w) measure(); } if (tab === 'explore') renderExplore(); renderCard(); }
$('src').innerHTML = Object.entries(SRC).map(([k, s]) => `<option value="${k}">${s.name}</option>`).join('');
$('src').onchange = e => setSrc(e.target.value);
function setMonth(i) { if (month === i) return; month = i; dirty = true; renderBars(); if (tab === 'explore') renderExplore(); renderCard(); }
function stopPlay() { clearInterval(playing); playing = 0; $('play').textContent = 'Play'; $('play').setAttribute('aria-pressed', 'false'); }
$('play').onclick = () => { if (playing) return stopPlay(); clearTimeout(autoT); if (month === LAST) { mf = first(); setMonth(first()); } $('play').textContent = 'Pause'; $('play').setAttribute('aria-pressed', 'true'); playing = setInterval(() => { if (month >= LAST) return stopPlay(); setMonth(month + 1); if (month === LAST) stopPlay(); }, LAST - first() > 9 ? 900 : 1500); };
function choose(x, move) {
  sel = x; clearTimeout(autoT); try { speechSynthesis.cancel(); } catch {}
  if (!x) { if (tab === 'tour') { const s = TOUR[stop]; if (scene !== s.scene) setScene(s.scene, true); focus = s.pick; } else focus = []; renderCard(); if (tab === 'explore') renderExplore(); dirty = true; return; }
  const s = x.kind === 'metric' ? 'goals' : 'world', was = scene; if (s !== scene) setScene(s, true); focus = x.kind === 'keyword' ? (x.at || []).map(q => q[0]) : [];
  if (x.kind === 'keyword') { if (!focus.length && x.g === 'usa') focus = ['us']; const c = byId[focus[0]]; if (c) fly([c.p[0], clamp(c.p[1], -60, 60), 1.15]); renderCard(); dirty = true; $('body').scrollTop = 0; return; }
  if (move || was !== s) fly(x.kind === 'country' ? [...x.p.map((v, i) => i ? clamp(v, -60, 60) : v), Math.max(1.5, cam.world.k)] : whole); renderCard(); dirty = true; $('body').scrollTop = 0;
}
document.querySelectorAll('[data-scene]').forEach(b => b.onclick = () => { if (scene !== b.dataset.scene || sel) setScene(b.dataset.scene); });
document.querySelectorAll('nav button').forEach((b, i, all) => { b.onclick = () => tabTo(b.dataset.tab); b.onkeydown = e => { const d = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (d) { const n = all[(i + d + all.length) % all.length]; n.focus(); n.click(); } }; });

/* ---------- pointer and keys ---------- */
const kMax = () => scene === 'world' ? 7 : 3.5;
function zoom(f) { const c = cam[scene]; anim = null; c.k = clamp(c.k * f, .8, kMax()); dirty = true; }
function pan(dx, dy) { const c = cam[scene]; anim = null; if (scene === 'world') { const s = 1 / (globeR() * c.k * RAD); c.x -= dx * s; c.y = clamp(c.y + dy * s, -80, 80); c.x = ((c.x + 540) % 360 + 360) % 360 - 180; } else { const R = discR() * c.k; c.x = clamp(c.x - dx / R, -1.7, 1.7); c.y = clamp(c.y - dy / R, -1.7, 1.7); } dirty = true; }
function hit(x, y, touch) {
  let best = null, bd = 1e9; for (const [X, Y, r, o] of hot) { const d = Math.hypot(X - x, Y - y); if (d < Math.max(r + 4, touch ? 22 : 12) && d - r < bd) { bd = d - r; best = o; } }
  if (best || scene !== 'world') return best; const [cx, cy] = centre(); if (Math.hypot(x - cx, y - cy) > globeR() * cam.world.k) return null;
  const ll = proj.invert([x, y]); return countries.find(c => shapes[c.geo] && d3.geoDistance(c.p, ll) < 1 && d3.geoContains(shapes[c.geo], ll)) || null;
}
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, ptr = new Map(); let moved = 0, spread = 0;
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, at(e)); moved = ptr.size > 1 ? 99 : 0; spread = 0; $('tip').hidden = true; };
cv.onpointermove = e => {
  const p = at(e), q = ptr.get(e.pointerId);
  if (!q) { if (e.pointerType === 'mouse') { const o = hit(...p); cv.classList.toggle('hot', !!o); const t = $('tip'); t.hidden = !o; if (o) { t.innerHTML = `<b>${esc(o.name)}</b>${o.kind === 'country' ? (visits(o, month) == null ? 'Not recorded' : `${comma(visits(o, month))} ${SRC[src].one}`) : `${esc(fmt(o, o.v[month]))}, ${Math.round(share(o, month) * 100)}% of goal`}`; t.style.left = clamp(p[0] + 16, 8, w - t.offsetWidth - 8) + 'px'; t.style.top = clamp(p[1] + 18, 8, h - t.offsetHeight - 8) + 'px'; } } return; }
  ptr.set(e.pointerId, p); moved += Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) zoom(d / spread); spread = d; pan((p[0] - q[0]) / 2, (p[1] - q[1]) / 2); } else if (moved > 5) { cv.classList.add('drag'); pan(p[0] - q[0], p[1] - q[1]); }
};
cv.onpointerup = cv.onpointercancel = e => { const p = at(e); ptr.delete(e.pointerId); cv.classList.remove('drag'); if (e.type === 'pointerup' && moved <= 5) { const o = hit(...p, e.pointerType !== 'mouse'); if (o) choose(o); else if (sel) choose(null); } };
cv.onpointerleave = () => $('tip').hidden = true;
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016))); }, {passive: false});
cv.onkeydown = e => { const k = {ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40]}[e.key]; if (k) pan(...k); else if (e.key === '+' || e.key === '=') zoom(1.25); else if (e.key === '-') zoom(.8); else if (e.key === 'Enter') { const o = hit(...centre(), true); if (o) choose(o); } else if (e.key === 'Escape' && sel) choose(null); else return; e.preventDefault(); };
$('zin').onclick = () => zoom(1.35); $('zout').onclick = () => zoom(1 / 1.35); $('home').onclick = () => fly(home(), 900);

/* ---------- search ---------- */
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const ALIAS = {us: 'usa america', uk: 'england great britain', ae: 'uae', cz: 'czech republic', kr: 'korea', nl: 'holland'}, extra = x => plain(x.name + ' ' + (ALIAS[x.id] || '') + (x.kind === 'metric' ? ' ' + AREA[x.area] + (/sign/i.test(x.name) ? ' sign-ups' : '') : ''));
$('q').oninput = () => { const q = plain($('q').value.trim()), ul = $('hits'); ul.hidden = !q; if (!q) return; const r = [...countries, ...metrics, ...keywords].filter(x => extra(x).includes(q)).sort((a, b) => plain(b.name).startsWith(q) - plain(a.name).startsWith(q) || a.name.localeCompare(b.name)).slice(0, 9); ul.innerHTML = r.length ? r.map(x => `<li><button data-id="${esc(x.id)}">${esc(x.name)}<span>${x.kind === 'country' ? 'Country' : x.kind === 'keyword' ? 'Keyword ' + place(x) : AREA[x.area]}</span></button></li>`).join('') : '<p>Nothing by that name. Try a country, or a word like “dating”.</p>'; ul.querySelectorAll('button').forEach(b => b.onclick = () => { $('q').value = ''; ul.hidden = true; choose(byId[b.dataset.id], true); }); };
$('q').onkeydown = e => { if (e.key === 'Enter') $('hits').querySelector('button')?.click(); if (e.key === 'Escape') { $('q').value = ''; $('hits').hidden = true; } if (e.key === 'ArrowDown') { $('hits').querySelector('button')?.focus(); e.preventDefault(); } };
$('hits').onkeydown = e => { const b = [...$('hits').querySelectorAll('button')], i = b.indexOf(document.activeElement); if (e.key === 'ArrowDown') { b[Math.min(i + 1, b.length - 1)].focus(); e.preventDefault(); } if (e.key === 'ArrowUp') { i ? b[i - 1].focus() : $('q').focus(); e.preventDefault(); } if (e.key === 'Escape') { $('hits').hidden = true; $('q').focus(); } };
document.addEventListener('pointerdown', e => { if (!e.target.closest('#find')) $('hits').hidden = true; });

/* ---------- start ---------- */
new ResizeObserver(() => { w = $('stage').clientWidth; h = $('stage').clientHeight; dpr = Math.min(2, devicePixelRatio || 1); cv.width = w * dpr; cv.height = h * dpr; measure(); }).observe($('stage'));
document.fonts?.ready.then(measure); document.fonts?.load('800 40px "Open Sans"').then(() => dirty = true, () => {});
addEventListener('resize', renderBars);
const kept = window.claude?.hot?.data;
$('start').onclick = () => $('begin').click();
kept?.stop != null ? goStop(kept.stop) : openMenu();
if (kept) { if (SRC[kept.src]) setSrc(kept.src); if (kept.month != null) setMonth(kept.month); if (kept.tab && kept.tab !== 'tour') { setScene(kept.scene, true); tabTo(kept.tab); } if (byId[kept.sel]) choose(byId[kept.sel], true); }
window.claude?.hot?.snapshot?.(() => ({stop: menu ? null : stop, src, month, tab, scene, sel: sel?.id})); window.claude?.hot?.ready?.();
window.bumpyWorld = {openKeywords, goStop, openMenu, choose: id => choose(byId[id] || null, true), setMonth, setScene, setSrc, get hot() { return hot; }, get state() { return {scene, src, month, stop, sel: sel?.id, idle: !anim && mf === month && (mix === 0 || mix === 1)}; }, tally, TOUR};
requestAnimationFrame(frame);
})();
