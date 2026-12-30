// The buildings. Each kind of gate has the shape engineers draw for it on paper, so you can read the city from above.
(function (root) {
  // one corner: x y z, lift (added after stretching to the height of the house), normal, material, u v
  const SIZE = 10;
  const M = { WALL: 0, ROOF: 1, RIM: 2, METAL: 3, LIGHT: 4, STONE: 5, DOOR: 6, TILE: 7, LEAF: 8, GOLD: 9 };

  class Shape {
    constructor() { this.v = []; }
    tri(a, b, c) { this.v.push(...a, ...b, ...c); return this; }
    quad(a, b, c, d) { return this.tri(a, b, c).tri(a, c, d); }
    get count() { return this.v.length / SIZE; }
    add(o, f = (p) => p) { for (let i = 0; i < o.v.length; i += SIZE) this.v.push(...f(o.v.slice(i, i + SIZE))); return this; }

    // straight walls over a floor plan [[x, z], ...] that runs with the inside on the right hand when seen from above
    walls(plan, y0, y1, { mat = M.WALL, l0 = 0, l1 = 0, smooth = false, flip = false } = {}) {
      const n = plan.length, nor = plan.map((p, i) => { const q = plan[(i + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
      const s = flip ? -1 : 1; let u = 0;
      for (let i = 0; i < n; i++) {
        const a = plan[i], b = plan[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 1e-5) continue;
        let na = nor[i], nb = nor[i];
        const mix = (p, q) => { const d = p[0] * q[0] + p[1] * q[1]; if (!smooth || d < 0.6) return null; const x = p[0] + q[0], z = p[1] + q[1], l = Math.hypot(x, z); return [x / l, z / l]; };
        na = mix(nor[(i + n - 1) % n], nor[i]) || na; nb = mix(nor[i], nor[(i + 1) % n]) || nb;
        const c = (p, y, l, m, uu, vv) => [p[0], y, p[1], l, m[0] * s, 0, m[1] * s, mat, uu, vv];
        this.quad(c(a, y0, l0, na, u, 0), c(b, y0, l0, nb, u + len, 0), c(b, y1, l1, nb, u + len, 1), c(a, y1, l1, na, u, 1));
        u += len;
      }
      return this;
    }
    top(plan, y, { mat = M.ROOF, lift = 0, center } = {}) {
      const c = center || plan.reduce((s, p) => [s[0] + p[0] / plan.length, s[1] + p[1] / plan.length], [0, 0]);
      const v = (p) => [p[0], y, p[1], lift, 0, 1, 0, mat, p[0], p[1]];
      for (let i = 0; i < plan.length; i++) this.tri(v(c), v(plan[i]), v(plan[(i + 1) % plan.length]));
      return this;
    }
    ring(a, b, y, { mat = M.RIM, lift = 0 } = {}) {
      const v = (p) => [p[0], y, p[1], lift, 0, 1, 0, mat, p[0], p[1]];
      for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; this.quad(v(a[i]), v(a[j]), v(b[j]), v(b[i])); }
      return this;
    }
    // a house: walls, a shining edge, and a roof that lies a little lower
    block(plan, { y0 = 0, y1 = 1, l0 = 0, l1 = 0, smooth = false, rim = 0.09, mat = M.WALL, center, roof = M.ROOF, edge = M.RIM } = {}) {
      const inner = inset(plan, rim);
      this.walls(plan, y0, y1, { l0, l1, smooth, mat });
      this.ring(plan, inner, y1, { lift: l1, mat: edge });
      this.walls(inner, y1, y1, { l0: l1 - 0.1, l1, mat: M.METAL, flip: true });
      this.top(inner, y1, { lift: l1 - 0.1, center, mat: roof });
      return this;
    }
    box(x, z, w, d, y0, y1, o = {}) {
      const p = rect(x, z, w, d), { mat = M.METAL, l0 = 0, l1 = 0 } = o;
      return this.walls(p, y0, y1, { mat, l0, l1 }).top(p, y1, { mat: o.top ?? mat, lift: l1 });
    }
    round(x, z, r, y0, y1, o = {}) {
      const p = circle(x, z, r, o.n || 10), r1 = o.r1 ?? r, q = circle(x, z, r1, o.n || 10), mat = o.mat ?? M.METAL, l0 = o.l0 || 0, l1 = o.l1 || 0;
      const n = p.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, f = (k) => { const a = (k / n) * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; }, na = f(i), nb = f(i + 1);
        const c = (pt, y, l, m, v) => [pt[0], y, pt[1], l, m[0], 0, m[1], mat, (i + (m === nb)) * r * 0.6, v];
        this.quad(c(p[i], y0, l0, na, 0), c(p[j], y0, l0, nb, 0), c(q[j], y1, l1, nb, 1), c(q[i], y1, l1, na, 1));
      }
      if (r1 > 0.001) this.top(q, y1, { lift: l1, mat: o.top ?? mat });
      return this;
    }
  }

  const rect = (x, z, w, d) => [[x - w, z - d], [x - w, z + d], [x + w, z + d], [x + w, z - d]].reverse();
  const circle = (x, z, r, n) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
  function inset(plan, d) {
    const n = plan.length;
    return plan.map((p, i) => {
      const a = plan[(i + n - 1) % n], b = plan[(i + 1) % n];
      const e = (u, v) => { const x = v[0] - u[0], z = v[1] - u[1], l = Math.hypot(x, z) || 1; return [-z / l, x / l]; };
      const n1 = e(a, p), n2 = e(p, b); let x = n1[0] + n2[0], z = n1[1] + n2[1]; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
      const k = d / Math.max(0.4, x * n1[0] + z * n1[1]);
      return [p[0] - x * k, p[1] - z * k];
    });
  }
  const arc = (cx, cz, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
  const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  const turn = (p) => (area(p) < 0 ? p.slice().reverse() : p);

  // the floor plans, roads come in from the left and leave on the right
  const D = turn([[-0.72, -0.72], ...arc(0.02, 0, 0.72, -Math.PI / 2, Math.PI / 2, 12), [-0.72, 0.72]]);
  const bend = (x, k, n) => Array.from({ length: n + 1 }, (_, i) => { const z = 0.72 - (1.44 * i) / n; return [x + k * (1 - (z / 0.72) ** 2), z]; });
  const shield = (x) => turn([
    ...Array.from({ length: 8 }, (_, i) => { const t = i / 8; return [x + t * (0.84 - x) , -0.72 * Math.pow(1 - t, 0.62) ]; }), [0.84, 0],
    ...Array.from({ length: 8 }, (_, i) => { const t = 1 - (i + 1) / 8; return [x + t * (0.84 - x), 0.72 * Math.pow(1 - t, 0.62)]; }),
    ...bend(x, 0.24, 6).slice(1, -1)]);
  const swap = turn([[-0.6, -0.76], [0.6, -0.4], [0.6, 0.4], [-0.6, 0.76]]);
  const tri = turn([[-0.7, -0.7], [0.42, 0], [-0.7, 0.7]]);
  const behind = (() => { const a = bend(-0.8, 0.24, 6), b = bend(-0.66, 0.24, 6).reverse(); return turn([...a, ...b]); })();

  const base = (s, p, grow = 0.07) => s.walls(inset(p, -grow), 0, 0, { l0: 0, l1: 0.16, mat: M.STONE }).ring(inset(p, -grow), p, 0, { lift: 0.16, mat: M.STONE });
  const roofBits = (s, x, z) => s.box(x, z, 0.13, 0.1, 1, 1, { l0: -0.1, l1: 0.12 }).box(x - 0.02, z + 0.24, 0.07, 0.07, 1, 1, { l0: -0.1, l1: 0.04 });

  const build = {
    // yes only when every road is lit
    and: () => { const s = base(new Shape(), D).block(D, { smooth: true, center: [0, 0] }); return roofBits(s, -0.38, -0.2); },
    // yes when at least one road is lit
    or: () => { const p = shield(-0.74); return base(new Shape(), p, 0.05).block(p, { smooth: true, center: [0.0, 0] }).round(-0.05, 0, 0.17, 1, 1, { l0: -0.1, l1: 0.1, n: 10 }); },
    // yes when the two roads differ: the same house with a loose wall behind it
    xor: () => { const p = shield(-0.52); return base(new Shape(), p, 0.03).block(p, { smooth: true, center: [0.1, 0] }).block(behind, { y1: 0.72, smooth: true, rim: 0.035, center: null }).round(0.06, 0, 0.1, 1, 1, { l0: -0.1, l1: 0.5, r1: 0.02, n: 8 }); },
    // the opposite: a wedge with a round tower at its tip
    not: () => base(new Shape(), tri, 0.05).block(tri, { center: [-0.33, 0] }).round(0.6, 0, 0.19, 0, 1, { l1: 0.25, n: 12, mat: M.WALL, top: M.LIGHT }),
    // a switch: wide on the side of the two roads, narrow where one leaves
    mux: () => base(new Shape(), swap).block(swap, { center: [0, 0] }).box(-0.1, 0, 0.3, 0.05, 1, 1, { l0: -0.1, l1: 0.06, mat: M.LIGHT }).box(0.14, 0, 0.05, 0.22, 1, 1, { l0: -0.1, l1: 0.06, mat: M.LIGHT }),
    // a keeper: a tower with a lantern that holds one yes or no
    keep: () => {
      const s = base(new Shape(), rect(0, 0, 0.72, 0.72)), p = rect(0, 0, 0.72, 0.72), q = rect(0, 0, 0.46, 0.46);
      s.block(p, { y1: 0.42, rim: 0.05, center: [0, 0] }).block(q, { y0: 0.42, y1: 1, l0: -0.1, rim: 0.07, center: [0, 0] });
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.box(x * 0.3, z * 0.3, 0.035, 0.035, 1, 1, { l0: -0.1, l1: 0.55 });
      s.box(0, 0, 0.23, 0.23, 1, 1, { l0: 0, l1: 0.46, mat: M.LIGHT });
      const r = rect(0, 0, 0.4, 0.4), v = (a, y, n) => [a[0], 1, a[1], y, n[0], 0.7, n[1], M.METAL, 0, 0];
      for (let i = 0; i < 4; i++) { const a = r[i], b = r[(i + 1) % 4], n = [(a[0] + b[0]) * 1.2, (a[1] + b[1]) * 1.2]; s.tri(v(a, 0.55, n), v(b, 0.55, n), v([0, 0], 0.86, n)); }
      return s;
    },
    // a key from outside: a round button
    key: () => new Shape().round(0, 0, 0.95, 0, 0, { l1: 0.3, n: 20, mat: M.STONE }).round(0, 0, 0.72, 0, 0, { l0: 0.3, l1: 0.62, r1: 0.66, n: 20, mat: M.METAL, top: M.LIGHT }),
    // the horn on its roof turns numbers into sound
    horn: () => {
      const s = base(new Shape(), rect(0, 0, 0.85, 0.85)).block(rect(0, 0, 0.85, 0.85), { center: [0, 0] });
      const n = 16, ring = (x, r) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [x, Math.cos(a) * r, Math.sin(a) * r]; });
      const rs = [[-0.55, 0.12], [0.0, 0.16], [0.45, 0.3], [0.75, 0.62]];
      for (let k = 0; k + 1 < rs.length; k++) { const a = ring(...rs[k]), b = ring(...rs[k + 1]); for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = (p, m) => [p[0], 1, p[2], p[1] + 0.75, m === M.LIGHT ? 1 : 0, p[1], p[2], m, 0, 0]; s.quad(c(a[i], M.GOLD), c(a[j], M.GOLD), c(b[j], M.GOLD), c(b[i], M.GOLD)); } }
      const e = ring(0.6, 0.42); for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = (p) => [p[0], 1, p[2], p[1] + 0.75, 1, 0.2, 0, M.LIGHT, 0, 0]; s.tri(c([0.6, 0, 0]), c(e[i]), c(e[j])); }
      return s.box(-0.1, 0, 0.08, 0.08, 1, 1, { l0: 0, l1: 0.6 });
    },
    // the library: one tower for each line of the program, sixteen windows for its sixteen yes or no
    tower: () => { const p = rect(0, 0, 0.56, 0.62); return new Shape().walls(inset(p, -0.05), 0, 0, { l1: 0.12, mat: M.STONE }).ring(inset(p, -0.05), p, 0, { lift: 0.12, mat: M.STONE }).block(p, { rim: 0.06, center: [0, 0] }).box(0.1, 0.05, 0.16, 0.16, 1, 1, { l0: -0.1, l1: 0.1 }); },
    // memory: a small house with one window
    house: () => {
      const w = 0.31, d = 0.33, h = 0.5, t = 0.36, s = new Shape(), p = rect(0, 0, w, d);
      s.walls(p, 0, 0, { l1: h, mat: M.WALL });
      const e = 0.05, a = [-w - e, h - 0.04, -d - e], b = [-w - e, h - 0.04, d + e], c = [w + e, h - 0.04, d + e], f = [w + e, h - 0.04, -d - e], r0 = [0, h + t, -d - e], r1 = [0, h + t, d + e];
      const v = (q, n, m) => [q[0], 0, q[2], q[1], ...n, m, q[2], q[1]];
      const n1 = [-0.75, 0.66, 0], n2 = [0.75, 0.66, 0];
      s.quad(v(a, n1, M.TILE), v(b, n1, M.TILE), v(r1, n1, M.TILE), v(r0, n1, M.TILE)).quad(v(c, n2, M.TILE), v(f, n2, M.TILE), v(r0, n2, M.TILE), v(r1, n2, M.TILE));
      s.tri(v([-w, h, d], [0, 0, 1], M.WALL), v([w, h, d], [0, 0, 1], M.WALL), v([0, h + t - 0.05, d], [0, 0, 1], M.WALL));
      s.tri(v([w, h, -d], [0, 0, -1], M.WALL), v([-w, h, -d], [0, 0, -1], M.WALL), v([0, h + t - 0.05, -d], [0, 0, -1], M.WALL));
      const g = 0.012; // its window, front and roof light
      s.quad(v([-0.15, 0.13, d + g], [0, 0, 1], M.LIGHT), v([0.15, 0.13, d + g], [0, 0, 1], M.LIGHT), v([0.15, 0.43, d + g], [0, 0, 1], M.LIGHT), v([-0.15, 0.43, d + g], [0, 0, 1], M.LIGHT));
      for (const k of [-1, 1]) { const q = (x, z) => { const X = k * x; return [X, h - 0.04 + (1 - x / (w + e)) * (t + 0.04) + 0.02, z]; }, n = k < 0 ? n1 : n2, c4 = [q(0.09, -0.12), q(0.09, 0.12), q(0.25, 0.12), q(0.25, -0.12)]; s.quad(...c4.map((x) => v(x, n, M.LIGHT))); }
      return s;
    },
    tree: () => new Shape().round(0, 0, 0.07, 0, 0, { l1: 0.4, n: 5, mat: M.STONE }).round(0, 0, 0.5, 0, 0, { l0: 0.35, l1: 1.0, r1: 0.16, n: 7, mat: M.LEAF }).round(0, 0, 0.36, 0, 0, { l0: 0.85, l1: 1.6, r1: 0, n: 7, mat: M.LEAF }),
    // the legs of the chip, where a real one would touch the board
    leg: () => {
      const s = new Shape(), w = 0.7, path = [[0, 0], [1.6, 0], [2.6, -2.6], [4.4, -2.9]];
      const v = (x, y, z, n) => [x, 0, z, y, ...n, M.GOLD, x, z];
      for (let i = 0; i + 1 < path.length; i++) { const [a, b] = path[i], [c, d] = path[i + 1], l = Math.hypot(c - a, d - b), n = [-(d - b) / l, (c - a) / l, 0], t = 0.35; s.quad(v(a, b, -w, n), v(a, b, w, n), v(c, d, w, n), v(c, d, -w, n)).quad(v(a, b, w, [0, 0, 1]), v(a, b - t, w, [0, 0, 1]), v(c, d - t, w, [0, 0, 1]), v(c, d, w, [0, 0, 1])).quad(v(a, b, -w, [0, 0, -1]), v(c, d, -w, [0, 0, -1]), v(c, d - t, -w, [0, 0, -1]), v(a, b - t, -w, [0, 0, -1])); }
      const [a, b] = path[3]; s.quad(v(a, b, w, [1, 0, 0]), v(a, b, -w, [1, 0, 0]), v(a, b - 0.35, -w, [1, 0, 0]), v(a, b - 0.35, w, [1, 0, 0]));
      return s;
    },
    // the heart: the tallest tower, in the middle of the city
    heart: () => {
      const s = new Shape(), o = (r, l0, l1, r1, k = {}) => s.round(0, 0, r, 0, 0, { l0, l1, r1, n: 24, mat: M.STONE, ...k });
      o(4.6, 0, 0.35, 4.6); o(3.9, 0.35, 0.7, 3.9); o(3.2, 0.7, 1.05, 3.2, { top: M.STONE });
      o(1.7, 1.05, 2.2, 1.35, { mat: M.METAL }); o(1.15, 2.2, 14, 0.72, { mat: M.WALL }); o(1.05, 14, 14.4, 1.25, { mat: M.GOLD }); o(0.5, 14.4, 15.2, 0.5, { mat: M.METAL });
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); s.box(x * 2.4, z * 2.4, 0.12, 0.12, 0, 0, { l0: 1.05, l1: 3.4, mat: M.GOLD }).box(x * 2.4, z * 2.4, 0.2, 0.2, 0, 0, { l0: 3.4, l1: 3.8, mat: M.LIGHT }); }
      return s;
    },
    ball: () => { const s = new Shape(), n = 20, m = 12, p = (i, j) => { const a = (i / n) * Math.PI * 2, b = (j / m) * Math.PI - Math.PI / 2, x = Math.cos(a) * Math.cos(b), y = Math.sin(b), z = Math.sin(a) * Math.cos(b); return [x, 0, z, y, x, y, z, M.LIGHT, 0, 0]; }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) s.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)); return s; },
    cube: (mat = M.METAL) => { const s = new Shape(), p = rect(0, 0, 1, 1); s.walls(p, 0, 1, { mat }).top(p, 1, { mat }); return s; },
  };

  root.TC = root.TC || {};
  root.TC.shapes = { build, SIZE, M, plans: { and: [D], or: [shield(-0.74)], xor: [shield(-0.52), behind], not: [tri, circle(0.6, 0, 0.19, 14)], mux: [swap], keep: [rect(0, 0, 0.72, 0.72), rect(0, 0, 0.42, 0.42)], tower: [rect(0, 0, 0.56, 0.62)], house: [[[-0.5, 0.7], [-0.5, -0.1], [0, -0.6], [0.5, -0.1], [0.5, 0.7]]], key: [circle(0, 0, 0.72, 20)], horn: [rect(0, 0, 0.8, 0.8)] } };
})(typeof self !== 'undefined' ? self : globalThis);
