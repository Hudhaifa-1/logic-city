// node tools/build-roads.js  -  finds a road for every signal and writes src/roads.js.
// Run it again after changing src/computer.js or src/plan.js.
const fs = require('fs'), path = require('path');
const TC = require('./load.js')('computer.js', 'plan.js');
const c = TC.buildComputer(), { P, X, Z, rom, ram, screen, blocked } = TC.plan, T = TC.T;
const NX = 74, NZ = 52;                          // streets: vertical ones at x = i - 0.5, horizontal ones at z = j - 0.5
const sx = (i) => i - 0.5, sz = (j) => j - 0.5, node = (i, j) => j * NX + i;
const LANE = 0.13 / P;                           // distance between two lanes, in blocks

// ------------------------------------------------ which places are free?
const wall = new Uint8Array(NX * NZ), house = new Uint8Array(NX * NZ); // house[i,j]: is block i,j built on?
for (const [x, z, w, h] of blocked) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  if (sx(i) > x - 0.4 && sx(i) < x + w - 0.6 && sz(j) > z - 0.4 && sz(j) < z + h - 0.6) wall[node(i, j)] = 1;
  if (i >= x && i < x + w && j >= z && j < z + h) house[node(i, j)] = 1;
}
for (const g of c.gates) if (g.t !== T.LINE) for (const z of [Math.floor(g.z), Math.ceil(g.z)]) house[node(Math.round(g.x), z)] = 1;
const isHouse = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ && house[node(i, j)];
// how far a lane may lie from the middle of the street, to each side, in lanes
const roomV = (i, j) => [isHouse(i - 1, j) ? 4 : 10, isHouse(i, j) ? 4 : 10];   // vertical street i, beside block row j
const roomH = (i, j) => [isHouse(i, j - 1) ? 4 : 10, isHouse(i, j) ? 4 : 10];   // horizontal street j, beside block column i
const cap = ([a, b]) => a + b + 1;

// ------------------------------------------------ what has to be connected
const nets = c.gates.map((g, id) => {
  if (g.t === T.LINE) return { id, from: { kind: 'h', j: Math.round(g.z + 0.5), x: g.x, end: null }, to: [] };
  return { id, from: { kind: 'v', i: Math.round(g.x) + 1, z: g.z, end: g.x + 0.27 }, to: [] };
});
c.gates.forEach((g, id) => {
  const n = g.in.length;
  g.in.forEach((s, k) => {
    const spread = g.t === T.HORN ? 0.055 : n > 3 ? 0.09 : 0.14;
    nets[s].to.push({ kind: 'v', i: Math.round(g.x), z: g.z + (k - (n - 1) / 2) * spread, end: g.x - 0.25 });
  });
});
const extra = [];                                // the last part of a road, inside a big block or up the big screen
const [A, B, C] = c.arrays;
const south = 14;
A.cols.forEach((s, k) => nets[s].to.push({ kind: 'h', j: south, x: rom.x + k * rom.dx + 0.09, tail: [[0, rom.z + 0.1 - 13.5]] }));
A.rows.forEach((s, k) => nets[s].to.push({ kind: 'v', i: 22, z: rom.z + (k + 0.5) * rom.dz + 0.24, tail: [[rom.x + 0.1 - 21.5, 0]] }));
B.cols.forEach((s, k) => nets[s].to.push({ kind: 'h', j: south, x: ram.x + k * ram.dx + 0.09, tail: [[0, ram.z + 0.1 - 13.5]] }));
B.rows.forEach((s, k) => nets[s].to.push({ kind: 'v', i: 50, z: ram.z + (k + 0.5) * ram.dz + 0.31, tail: [[20.9, 0]] }));
B.data.forEach((s, k) => nets[s].to.push({ kind: 'h', j: south, x: ram.x + (2 * k + 1) * ram.dx + 0.045, tail: [[0, ram.z + 0.1 - 13.5]] }));
nets[B.we].to.push({ kind: 'h', j: south, x: ram.x + 0.045, tail: [[0, ram.z + 0.1 - 13.5]] });
const foot = 2;                                  // the street in front of the screen
C.cols.forEach((s, k) => nets[s].to.push({ kind: 'h', j: foot, x: 35.5 + ((k - 15.5) * screen.pitch) / P, up: 'col' }));
C.rows.forEach((s, k) => nets[s].to.push({ kind: 'h', j: foot, x: 35.5 + (k & 1 ? 1 : -1) * (6.95 + (31 - k) * 0.026), up: 'row', row: k, side: k & 1 ? 1 : -1 }));
C.data.forEach((s, k) => nets[s].to.push({ kind: 'h', j: foot, x: 35.5 + 0.21 + k * 0.05 - 0.05, up: 'data' }));
nets[C.we].to.push({ kind: 'h', j: foot, x: 35.5 - 0.21, up: 'data' });

// ------------------------------------------------ find the way
const useV = new Uint16Array(NX * NZ), useH = new Uint16Array(NX * NZ); // useV[i,j]: street i between z j and j+1
const INF = 1e9, S = NX * NZ * 2, dist = new Float64Array(S), from = new Int32Array(S);
const heapK = new Float64Array(S * 6), heapV = new Int32Array(S * 6); let hn = 0;
const push = (k, v) => { let i = hn++; while (i) { const p = (i - 1) >> 1; if (heapK[p] <= k) break; heapK[i] = heapK[p]; heapV[i] = heapV[p]; i = p; } heapK[i] = k; heapV[i] = v; };
const pop = () => {
  const v = heapV[0], k = heapK[--hn], w = heapV[hn]; let i = 0;
  for (;;) { let q = 2 * i + 1; if (q >= hn) break; if (q + 1 < hn && heapK[q + 1] < heapK[q]) q++; if (heapK[q] >= k) break; heapK[i] = heapK[q]; heapV[i] = heapV[q]; i = q; }
  heapK[i] = k; heapV[i] = w; return v;
};
const crowd = (u, k) => { const f = (u + 1) / k; return 1 + (f > 0.55 ? (f - 0.55) * 4 : 0) + (f > 1 ? 14 * (f - 1) + 6 : 0); };
const costV = (i, j) => crowd(useV[node(i, j)], cap(roomV(i, j)));
const costH = (i, j) => crowd(useH[node(i, j)], cap(roomH(i, j)));
const ends = (p) => (p.kind === 'v' ? { a: [p.i, Math.floor(p.z + 0.5)], b: [p.i, Math.floor(p.z + 0.5) + 1], fa: p.z + 0.5 - Math.floor(p.z + 0.5) } : { a: [Math.floor(p.x + 0.5), p.j], b: [Math.floor(p.x + 0.5) + 1, p.j], fa: p.x + 0.5 - Math.floor(p.x + 0.5) });

function route(net) {
  // pieces of street this road covers: key -> [from, to] along the street
  const runs = [];                               // { v: is it a vertical street, s: street, a, b }
  const V = new Set(), H = new Set();
  const nodes = new Set();
  const cover = (v, s, a, b) => { if (a !== b) runs.push({ v, s, a: Math.min(a, b), b: Math.max(a, b) }); };
  const src = ends(net.from), f = net.from;
  const pos = (p) => (p.kind === 'v' ? p.z : p.x), street = (p) => (p.kind === 'v' ? p.i : p.j);
  const order = net.to.map((t) => t).sort((p, q) => Math.abs(pos(p) - pos(f)) + (p.kind === f.kind ? Math.abs(street(p) - street(f)) : 9) - Math.abs(pos(q) - pos(f)) - (q.kind === f.kind ? Math.abs(street(q) - street(f)) : 9));
  let started = false;
  for (const t of order) {
    const dst = ends(t);
    if (t.kind === f.kind && street(t) === street(f) && dst.a[0] === src.a[0] && dst.a[1] === src.a[1]) { cover(t.kind === 'v', street(t), pos(f), pos(t)); continue; }
    dist.fill(INF); hn = 0;
    const seed = (n, dir, d) => { const s = n * 2 + dir; if (d < dist[s]) { dist[s] = d; from[s] = -1; push(d, s); } };
    const dirOf = (p) => (p.kind === 'v' ? 0 : 1);
    if (!wall[node(...src.a)]) seed(node(...src.a), dirOf(f), src.fa);
    if (!wall[node(...src.b)]) seed(node(...src.b), dirOf(f), 1 - src.fa);
    for (const n of nodes) { seed(n, 0, started ? 0.01 : 0); seed(n, 1, 0.01); }
    const goal = [[node(...dst.a), dst.fa], [node(...dst.b), 1 - dst.fa]], gd = dirOf(t);
    let best = INF, bs = -1;
    while (hn) {
      const d0 = heapK[0], s = pop(); if (d0 > dist[s]) continue; if (d0 >= best) break;
      const n = s >> 1, dir = s & 1, i = n % NX, j = (n / NX) | 0;
      for (const [g, w] of goal) if (g === n) { const d = d0 + w + (dir === gd ? 0 : 0.6); if (d < best) { best = d; bs = s; } }
      const go = (i2, j2, nd, w) => { if (i2 < 0 || j2 < 0 || i2 >= NX || j2 >= NZ) return; const m = node(i2, j2); if (wall[m]) return; const q = m * 2 + nd, d = d0 + w + (nd === dir ? 0 : 0.6); if (d < dist[q]) { dist[q] = d; from[q] = s; push(d, q); } };
      go(i, j - 1, 0, j > 0 ? costV(i, j - 1) : 9); go(i, j + 1, 0, costV(i, j));
      go(i - 1, j, 1, i > 0 ? costH(i - 1, j) : 9); go(i + 1, j, 1, costH(i, j));
    }
    if (bs < 0) { console.log('no road', c.gates[net.id].name, t); continue; }
    started = true;
    // walk back and mark
    let s = bs; const last = bs >> 1;
    cover(t.kind === 'v', street(t), pos(t), t.kind === 'v' ? sz((last / NX) | 0) : sx(last % NX));
    while (s >= 0) {
      const n = s >> 1, p = from[s]; nodes.add(n);
      if (p >= 0) {
        const m = p >> 1, i = n % NX, j = (n / NX) | 0, i2 = m % NX, j2 = (m / NX) | 0;
        if (i === i2) { cover(true, i, sz(j), sz(j2)); const k = node(i, Math.min(j, j2)); if (!V.has(k)) { V.add(k); useV[k]++; } }
        else { cover(false, j, sx(i), sx(i2)); const k = node(Math.min(i, i2), j); if (!H.has(k)) { H.add(k); useH[k]++; } }
      } else if (n === node(...src.a) || n === node(...src.b)) {
        cover(f.kind === 'v', street(f), pos(f), f.kind === 'v' ? sz((n / NX) | 0) : sx(n % NX));
      }
      s = p;
    }
  }
  net.V = V; net.H = H; net.runs = runs;
}
const size = (n) => n.to.reduce((m, t) => Math.max(m, (t.kind === 'v' ? Math.abs(sx(t.i) - (n.from.kind === 'v' ? sx(n.from.i) : n.from.x)) + Math.abs(t.z - (n.from.z ?? sz(n.from.j))) : 40)), 0);
const list = nets.filter((n) => n.to.length).sort((a, b) => size(a) - size(b));
const t0 = Date.now();
for (const n of list) route(n);
const over = () => { let k = 0; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { k += Math.max(0, useV[node(i, j)] - cap(roomV(i, j))) + Math.max(0, useH[node(i, j)] - cap(roomH(i, j))); } return k; };
console.log('first try, too crowded by', over(), 'after', Date.now() - t0, 'ms');
for (let round = 0; round < 3 && over(); round++) {
  for (const n of list) {
    let bad = false;
    for (const k of n.V) if (useV[k] > cap(roomV(k % NX, (k / NX) | 0))) bad = true;
    for (const k of n.H) if (useH[k] > cap(roomH(k % NX, (k / NX) | 0))) bad = true;
    if (!bad) continue;
    for (const k of n.V) useV[k]--; for (const k of n.H) useH[k]--;
    route(n);
  }
  console.log('again, too crowded by', over(), 'after', Date.now() - t0, 'ms');
}

// ------------------------------------------------ give every road its own lane
const streets = new Map();
for (const n of list) {
  const by = new Map();
  for (const r of n.runs) { const k = (r.v ? 'v' : 'h') + r.s; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  n.lanes = [];
  for (const [k, rs] of by) {
    rs.sort((p, q) => p.a - q.a); let cur = null;
    for (const r of rs) { if (cur && r.a <= cur.b + 1e-6) cur.b = Math.max(cur.b, r.b); else { cur = { v: r.v, s: r.s, a: r.a, b: r.b, net: n }; n.lanes.push(cur); if (!streets.has(k)) streets.set(k, []); streets.get(k).push(cur); } }
  }
}
let shared = 0;
for (const rs of streets.values()) {
  rs.sort((p, q) => (q.b - q.a) - (p.b - p.a));
  const lanes = new Map();
  for (const r of rs) {
    let lo = 10, hi = 10;
    for (let k = Math.floor(r.a + 0.5); k <= Math.floor(r.b + 0.5 - 1e-6); k++) { const [p, q] = r.v ? roomV(r.s, k) : roomH(k, r.s); lo = Math.min(lo, p); hi = Math.min(hi, q); }
    let bestLane = 0, bestHit = INF;
    for (let k = 0; k <= 20; k++) {
      const o = k & 1 ? (k + 1) >> 1 : -(k >> 1);
      if (o < -lo || o > hi) continue;
      const hit = (lanes.get(o) || []).reduce((s, q) => s + (q.a < r.b + 0.08 && q.b > r.a - 0.08 ? 1 : 0), 0);
      if (hit < bestHit) { bestHit = hit; bestLane = o; if (!hit) break; }
    }
    if (bestHit) shared++;
    if (!lanes.has(bestLane)) lanes.set(bestLane, []);
    lanes.get(bestLane).push(r); r.o = bestLane * LANE;
  }
}
console.log('streets', streets.size, 'lanes that had to be shared', shared);

// ------------------------------------------------ turn it into short straight pieces, measured from the start of the road
const out = [], total = new Float64Array(c.gates.length); // net, x0, y0, z0, x1, y1, z1, d0, d1
const lift = (v) => (v ? 0.05 : 0.035);
for (const n of list) {
  const pts = [], links = [], key = new Map();
  const at = (x, z) => { const k = x.toFixed(4) + ',' + z.toFixed(4); if (!key.has(k)) { key.set(k, pts.length); pts.push([x, z]); links.push([]); } return key.get(k); };
  const join = (p, q, v) => { if (p !== q) { links[p].push([q, v]); links[q].push([p, v]); } };
  const pins = [n.from, ...n.to];
  const marks = n.lanes.map(() => []);
  n.lanes.forEach((r, a) => {
    n.lanes.forEach((q, b) => {
      if (a >= b || r.v === q.v) return;
      const v = r.v ? r : q, h = r.v ? q : r, x = sx(v.s), z = sz(h.s);
      if (z < v.a - 1e-6 || z > v.b + 1e-6 || x < h.a - 1e-6 || x > h.b + 1e-6) return;
      const p = at(x + v.o, z + h.o); marks[a].push(p); marks[b].push(p);
    });
  });
  const pinAt = pins.map((p) => {
    const s = p.kind === 'v' ? p.i : p.j, w = p.kind === 'v' ? p.z : p.x;
    let k = n.lanes.findIndex((r) => r.v === (p.kind === 'v') && r.s === s && w >= r.a - 1e-6 && w <= r.b + 1e-6);
    const lane = n.lanes[k];
    if (k < 0) { // straight across the street
      const q = p.kind === 'v' ? at(sx(p.i), p.z) : at(p.x, sz(p.j)); return q;
    }
    const q = p.kind === 'v' ? at(sx(p.i) + lane.o, p.z) : at(p.x, sz(p.j) + lane.o);
    marks[k].push(q); return q;
  });
  n.lanes.forEach((r, k) => { const ps = [...new Set(marks[k])].sort((p, q) => (r.v ? pts[p][1] - pts[q][1] : pts[p][0] - pts[q][0])); for (let i = 1; i < ps.length; i++) join(ps[i - 1], ps[i], r.v); });
  // shortest way from the start to every end
  const L = pts.map(() => INF), prev = pts.map(() => -1), done = pts.map(() => false), src = pinAt[0];
  L[src] = 0;
  for (;;) { let u = -1; for (let i = 0; i < pts.length; i++) if (!done[i] && L[i] < INF && (u < 0 || L[i] < L[u])) u = i; if (u < 0) break; done[u] = true; for (const [w] of links[u]) { const d = L[u] + Math.hypot(pts[u][0] - pts[w][0], pts[u][1] - pts[w][1]); if (d < L[w] - 1e-9) { L[w] = d; prev[w] = u; } } }
  const kids = new Map(), used = new Set();
  pinAt.forEach((p, k) => { if (L[p] === INF) { console.log('lost end', c.gates[n.id].name, k); return; } while (p !== src && !used.has(p)) { used.add(p); const q = prev[p]; if (!kids.has(q)) kids.set(q, []); kids.get(q).push(p); p = q; } });
  // where the road starts: at the door of its house, or far inside a big block
  const g = c.gates[n.id], W = ([x, z]) => [X(x), Z(z)];
  let lead = 0; const [ax, az] = W(pts[src]);
  const add = (x0, y0, z0, x1, y1, z1, d0) => { const d1 = d0 + Math.hypot(x1 - x0, y1 - y0, z1 - z0); out.push([n.id, x0, y0, z0, x1, y1, z1, d0, d1]); total[n.id] = Math.max(total[n.id], d1); return d1; };
  if (n.from.end) lead = add(X(n.from.end), 0.05, Z(n.from.z), ax, 0.05, az, 0);
  else if (g.name.startsWith('pixel')) lead = add(ax, screen.base, screen.z + 0.4, ax, 0.05, az, 0);
  else lead = add(ax, 0.05, Z(rom.z + 0.1), ax, 0.05, az, 0);
  const isPin = new Set(pinAt.slice(1));
  // corners are cut, like on a real circuit board
  const walk = (p, q, d, startCut) => { // draws p -> q, then goes on
    const [x0, z0] = W(pts[p]), [x1, z1] = W(pts[q]), len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, y = lift(Math.abs(uz) > Math.abs(ux));
    const next = kids.get(q) || [];
    let cut = 0;
    if (next.length === 1 && !isPin.has(q)) {
      const [x2, z2] = W(pts[next[0]]), l2 = Math.hypot(x2 - x1, z2 - z1), vx = (x2 - x1) / l2, vz = (z2 - z1) / l2;
      if (Math.abs(ux * vx + uz * vz) < 0.01) {
        cut = Math.min(0.5, (len - startCut) * 0.48, l2 * 0.45);
        const e = add(x0 + ux * startCut, y, z0 + uz * startCut, x1 - ux * cut, y, z1 - uz * cut, d), f = add(x1 - ux * cut, y, z1 - uz * cut, x1 + vx * cut, y, z1 + vz * cut, e);
        walk(q, next[0], f, cut); return;
      }
    }
    const e = add(x0 + ux * startCut, y, z0 + uz * startCut, x1, y, z1, d);
    for (const k of next) walk(q, k, e, 0);
    dAt[q] = e;
  };
  const dAt = {}; dAt[src] = lead;
  for (const k of kids.get(src) || []) walk(src, k, lead, 0);
  // the last steps: to a door, into a big block, or up the screen
  n.to.forEach((t, k) => {
    const p = pinAt[k + 1]; if (L[p] === INF) return;
    const [x, z] = W(pts[p]), d = dAt[p] ?? lead;
    if (t.up) {
      const face = screen.z + 0.62, back = screen.z - 0.5; let e = add(x, 0.05, z, x, 0.05, face, d);
      if (t.up === 'row') { const y = screen.base + (31.5 - t.row) * screen.pitch; e = add(x, 0.05, face, x, y, face, e); add(x, y, face, t.side * 16.05 * screen.pitch, y, face, e); }
      else add(x, 0.05, face, x, screen.base - 0.3, face, e);
    } else if (t.tail) add(x, 0.05, z, x + t.tail[0][0] * P, 0.05, z + t.tail[0][1] * P, d);
    else add(x, 0.05, z, X(t.end), 0.05, Z(t.z), d);
  });
}
console.log('pieces', out.length, 'longest road', Math.max(...total).toFixed(0), 'all roads together', out.reduce((s, o) => s + o[8] - o[7], 0).toFixed(0));
const data = new Int16Array(out.length * 9);
out.forEach((o, i) => o.forEach((v, k) => { data[i * 9 + k] = k ? Math.round(v * 50) : v; }));
const text = Buffer.from(data.buffer).toString('base64');
fs.writeFileSync(path.join(__dirname, '..', 'src', 'roads.js'), `// Made by tools/build-roads.js. Every road in short pieces: signal, start, end, distance from the start of the road.\n(function (r) { r.TC = r.TC || {}; r.TC.roads = '${text}'; })(typeof self !== 'undefined' ? self : globalThis);\n`);
// a flat picture of the plan, to look at
if (process.argv[2]) {
  const s = 8, W = 226, H = 158, ox = 113, oz = 78;
  const col = ['#ffb347', '#ff8c5a', '#7fd6ff', '#b99cff', '#4fd1c5', '#ffcf5a', '#ff6fae', '#8fb7ff', '#b6e36b', '#ffe27a', '#9ad0ff', '#ffa0a0', '#7ce0a8', '#ff9966', '#ffd0a0', '#ffcc88', '#a0ffd0', '#a0e0ff', '#fff'];
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * s}" height="${H * s}" viewBox="${-ox} ${-oz} ${W} ${H}"><rect x="${-ox}" y="${-oz}" width="${W}" height="${H}" fill="#0a1020"/>`;
  for (const o of out) if (o[2] < 1 && o[5] < 1) svg += `<line x1="${o[1].toFixed(2)}" y1="${o[3].toFixed(2)}" x2="${o[4].toFixed(2)}" y2="${o[6].toFixed(2)}" stroke="${col[c.gates[o[0]].d % col.length]}" stroke-width=".07" opacity=".8"/>`;
  for (const g of c.gates) if (g.t !== T.LINE) svg += `<rect x="${X(g.x) - 0.75}" y="${Z(g.z) - 0.75}" width="1.5" height="1.5" fill="${col[g.d % col.length]}"/>`;
  fs.writeFileSync(process.argv[2], svg + '</svg>');
}
