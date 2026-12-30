// Draws the city. Plain WebGL 2, no libraries.
(function (root) {
  const TC = root.TC, { plan, shaders, shapes, T } = TC, { X, Z, P } = plan;

  // ------------------------------------------------ a little mathematics
  const M4 = {
    mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
    persp(f, asp, n, fr) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (fr + n) / (n - fr), -1, 0, 0, (2 * fr * n) / (n - fr), 0]); },
    ortho(l, r, b, t, n, f) { return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]); },
    look(e, c, u) {
      let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]]; let l = Math.hypot(...z); z = z.map((v) => v / l);
      let x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]]; l = Math.hypot(...x); x = x.map((v) => v / l);
      const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], d = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]);
    },
    inv(m) {
      const o = new Float32Array(16), a = m, b = [];
      b[0] = a[0] * a[5] - a[1] * a[4]; b[1] = a[0] * a[6] - a[2] * a[4]; b[2] = a[0] * a[7] - a[3] * a[4]; b[3] = a[1] * a[6] - a[2] * a[5]; b[4] = a[1] * a[7] - a[3] * a[5]; b[5] = a[2] * a[7] - a[3] * a[6];
      b[6] = a[8] * a[13] - a[9] * a[12]; b[7] = a[8] * a[14] - a[10] * a[12]; b[8] = a[8] * a[15] - a[11] * a[12]; b[9] = a[9] * a[14] - a[10] * a[13]; b[10] = a[9] * a[15] - a[11] * a[13]; b[11] = a[10] * a[15] - a[11] * a[14];
      const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
      o[0] = (a[5] * b[11] - a[6] * b[10] + a[7] * b[9]) * d; o[1] = (a[2] * b[10] - a[1] * b[11] - a[3] * b[9]) * d; o[2] = (a[13] * b[5] - a[14] * b[4] + a[15] * b[3]) * d; o[3] = (a[10] * b[4] - a[9] * b[5] - a[11] * b[3]) * d;
      o[4] = (a[6] * b[8] - a[4] * b[11] - a[7] * b[7]) * d; o[5] = (a[0] * b[11] - a[2] * b[8] + a[3] * b[7]) * d; o[6] = (a[14] * b[2] - a[12] * b[5] - a[15] * b[1]) * d; o[7] = (a[8] * b[5] - a[10] * b[2] + a[11] * b[1]) * d;
      o[8] = (a[4] * b[10] - a[5] * b[8] + a[7] * b[6]) * d; o[9] = (a[1] * b[8] - a[0] * b[10] - a[3] * b[6]) * d; o[10] = (a[12] * b[4] - a[13] * b[2] + a[15] * b[0]) * d; o[11] = (a[9] * b[2] - a[8] * b[4] - a[11] * b[0]) * d;
      o[12] = (a[5] * b[7] - a[4] * b[9] - a[6] * b[6]) * d; o[13] = (a[0] * b[9] - a[1] * b[7] + a[2] * b[6]) * d; o[14] = (a[13] * b[1] - a[12] * b[3] - a[14] * b[0]) * d; o[15] = (a[8] * b[3] - a[9] * b[1] + a[10] * b[0]) * d;
      return o;
    },
  };

  const hex = (h) => [1, 3, 5].map((k) => (parseInt(h.slice(k, k + 2), 16) / 255) ** 2.2);
  const COLORS = { library: '#ffb65c', shelves: '#ffb65c', floors: '#ffb65c', memory: '#5fc4ff', address: '#5fc4ff', streets: '#5fc4ff', screen: '#9aa8ff', painter: '#9aa8ff', translator: '#b588ff', pockets: '#27dcc2', calculator: '#ffe04a', multiplier: '#ff5fa6', sorting: '#7bea86', counter: '#ff7560', keys: '#5a94ff', dice: '#b9f258', bell: '#ffd894', horn: '#ff9a55', heart: '#ff4a5c' };
  // lamps of the big screen: dark, red, green, yellow, blue, pink, sky, white
  const INK = [[0, 0, 0], [1, 0.13, 0.09], [0.10, 0.86, 0.24], [1, 0.66, 0.08], [0.11, 0.25, 1], [1, 0.16, 0.55], [0.10, 0.75, 1], [0.95, 0.92, 0.86]];
  const HEIGHT = { [T.AND]: 1.5, [T.OR]: 1.25, [T.XOR]: 2.0, [T.NOT]: 0.75, [T.MUX]: 1.1, [T.KEEP]: 2.4, [T.KEY]: 0.6, [T.HORN]: 2.6 };
  const SHAPE = { [T.AND]: 'and', [T.OR]: 'or', [T.XOR]: 'xor', [T.NOT]: 'not', [T.MUX]: 'mux', [T.KEEP]: 'keep', [T.KEY]: 'key', [T.HORN]: 'horn' };

  class Renderer {
    constructor(canvas, city) {
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      if (!gl) throw new Error('webgl2');
      Object.assign(this, { gl, canvas, city, scale: 1, samples: 4, bolts: [], sparks: [], focus: { x: 0, z: 0, w: 1, d: 1, k: 0 }, flash: 0, pick: -1, ring: { r: 0, k: 0 }, fast: 1, red: 0, dim: 1 });
      this.half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
      this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      this.prog = {};
      for (const [k, [v, f]] of Object.entries(shaders)) this.prog[k] = this.program(k, v, f);
      this.rect = [plan.west, plan.north, plan.east, plan.south];
      const s = plan.screen; this.board = [16 * s.pitch, s.base, s.z, 32 * s.pitch];
      this.makeTextures(); this.makeHouses(); this.makeRoads(); this.makeShadow();
      this.fxBuf = gl.createBuffer(); this.fxVao = gl.createVertexArray(); gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
      [[0, 3, 0], [1, 4, 12], [2, 3, 28]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); });
      this.empty = gl.createVertexArray();
    }

    program(name, vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
      const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
      return { p, u };
    }

    texture(w, h, inner, format, type, data, { linear = false, mips = false } = {}) {
      const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, data);
      const f = linear ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }

    makeTextures() {
      const gl = this.gl, n = this.city.gates.length + 1; // the last one is the heart
      this.netH = Math.ceil(n / 64); this.netData = new Float32Array(64 * this.netH * 4);
      this.tNet = this.texture(64, this.netH, gl.RGBA32F, gl.RGBA, gl.FLOAT, this.netData);
      this.romData = new Uint8Array(32 * 16 * 4); this.tRom = this.texture(32, 16, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.romData);
      this.ramData = new Uint8Array(16 * 16 * 4); this.tRam = this.texture(16, 16, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.ramData);
      this.pixData = new Uint8Array(32 * 32 * 4); this.pixSoft = new Float32Array(32 * 32 * 3);
      this.tPix = this.texture(32, 32, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.pixData, { linear: true, mips: true });
      this.tPlan = this.texture(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 26, 46, 0]), { linear: true });
      this.GW = 250; this.GH = 180;
      this.tGlow = this.half ? this.texture(this.GW, this.GH, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null, { linear: true }) : this.texture(this.GW, this.GH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, { linear: true });
      this.fGlow = this.target(this.tGlow);
    }
    target(tex) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return f; }

    // ------------------------------------------------ everything that stands on the island
    makeHouses() {
      const { gates, districts } = this.city, by = {}, put = (shape, x, y, z, h, color, seed, kind, id, bit = 0, size = 1) => { (by[shape] = by[shape] || []).push(x, y, z, h, ...color, seed, kind, id, bit, size); };
      let z = 7; const rnd = () => { z = (Math.imul(z, 1103515245) + 12345) >>> 0; return (z >>> 8) / 16777216; };
      this.spots = [];
      const tint = {}; for (const k in COLORS) tint[k] = hex(COLORS[k]); this.tint = tint;
      gates.forEach((g, i) => {
        if (g.t === T.LINE) { this.spots.push(null); return; }
        const d = districts[g.d].id, tall = { calculator: 1.25, multiplier: 1.0, pockets: 1.05, translator: 1.35, counter: 1.1 }[d] || 1, h = HEIGHT[g.t] * tall * (0.85 + rnd() * 0.45), x = X(g.x), zz = Z(g.z);
        put(SHAPE[g.t], x, 0, zz, h, tint[d], rnd(), 0, i, 0, g.t === T.HORN ? 1.5 : g.t === T.KEY ? 1.05 : 1);
        this.spots.push({ x, z: zz, h: h + (g.t === T.KEEP ? 0.9 : 0.2), r: 0.8 });
      });
      for (let i = 0; i < 512; i++) { const [x, zz] = plan.tower(i); put('tower', x, 0, zz, 3.5 + 0.25 * Math.sin(i * 1.7) + ((i * 7) % 5) * 0.12, tint.library, rnd(), 1, i); }
      for (let i = 0; i < 256; i++) for (let b = 0; b < 8; b++) { const [x, zz] = plan.house(i, b); put('house', x, 0, zz, 1, tint.memory, rnd(), 2, i, b); }
      this.heart = gates.length; put('heart', X(35.5), 0, Z(20), 14, tint.heart, 0.3, 0, this.heart);
      put('ball', X(35.5), 16.3, Z(20), 1, tint.heart, 0, 0, this.heart, 0, 1.25);
      const stone = [0.2, 0.24, 0.36], sc = plan.screen, B = this.board, W = B[0] + 2.0, top = B[1] + B[3] + 0.9;
      // the big screen: frame, ribs behind it and two strong legs
      const cube = (x, y, zz, sx, sy, sz) => (this.boxes = this.boxes || []).push([x, y, zz, sx, sy, sz]);
      cube(0, B[1] - 1.1, sc.z, W, top - B[1] + 1.1, 0.5); cube(0, top, sc.z + 0.1, W + 0.3, 0.45, 0.85); cube(0, B[1] - 1.6, sc.z + 0.1, W + 0.3, 0.6, 0.85);
      for (const s of [-1, 1]) { cube(s * (W + 0.35), B[1] - 1.6, sc.z + 0.1, 0.45, top - B[1] + 2.05, 0.85); cube(s * (W * 0.72), 0, sc.z - 0.9, 1.1, B[1] - 1, 0.9); cube(s * W * 0.72, 0, sc.z - 1.6, 0.8, top - 3, 0.6); }
      for (let k = 0; k < 7; k++) cube(0, B[1] + 2 + k * 6, sc.z - 0.8, W - 0.5, 0.35, 0.4);
      cube(0, 0, sc.z - 0.6, W * 0.72, 0.5, 2.0);
      // trees, wherever there is room
      const taken = (x, zz) => this.spots.some((s) => s && Math.abs(s.x - x) < 1.9 && Math.abs(s.z - zz) < 1.9);
      const inside = (c, r) => plan.blocked.some(([a, b, w, h]) => c > a - 1 && c < a + w && r > b - 1 && r < b + h);
      const cars = new Set(); this.roadCells(cars);
      let n = 0; for (let k = 0; k < 5200 && n < 460; k++) { const x = plan.west + 2 + rnd() * (plan.east - plan.west - 4), zz = plan.north + 2 + rnd() * (plan.south - plan.north - 4), c = x / P + 35.5, r = zz / P + 23.5; if (inside(c, r) || taken(x, zz) || cars.has(Math.round(x / 0.8) + ',' + Math.round(zz / 0.8))) continue; n++; put('tree', x, 0, zz, 1, [0.1, 0.3, 0.2], rnd(), 3, 0, rnd() * 6.28, 0.6 + rnd() * 0.75); }
      for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283, x = X(35.5) + Math.cos(a) * 6.2, zz = Z(20) + Math.sin(a) * 6.2; if (!cars.has(Math.round(x / 0.8) + ',' + Math.round(zz / 0.8))) put('tree', x, 0, zz, 1, [0.1, 0.3, 0.2], rnd(), 3, 0, a, 1.1); }
      // the legs of the chip
      const legs = (k, a, b, f) => { for (let i = 0; i < k; i++) f(a + ((b - a) * (i + 0.5)) / k); };
      legs(26, plan.north + 4, plan.south - 4, (q) => { put('leg', plan.east, -0.9, q, 1, stone, 0, 3, 0, 0, 1); put('leg', plan.west, -0.9, q, 1, stone, 0, 3, 0, Math.PI, 1); });
      legs(38, plan.west + 4, plan.east - 4, (q) => { put('leg', q, -0.9, plan.south, 1, stone, 0, 3, 0, -Math.PI / 2, 1); put('leg', q, -0.9, plan.north, 1, stone, 0, 3, 0, Math.PI / 2, 1); });

      const gl = this.gl; this.groups = [];
      const make = (verts, inst, count, order) => {
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        // corners that are the same are sent only once
        const seen = new Map(), flat = [], index = new Uint16Array(count);
        for (let i = 0; i < count; i++) { const c = verts.slice(i * 10, i * 10 + 10), key = c.map((v) => Math.round(v * 5000)).join(); let k = seen.get(key); if (k === undefined) { k = seen.size; seen.set(key, k); flat.push(...c); } index[i] = k; }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(flat), gl.STATIC_DRAW);
        [[0, 4, 0], [1, 4, 16], [2, 2, 32]].forEach(([l, s, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 40, o); });
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst), gl.STATIC_DRAW);
        [3, 4, 5].forEach((l, k) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(l, 1); });
        this.groups.push({ vao, count, n: inst.length / 12, order });
      };
      for (const k in by) { const s = shapes.build[k](); make(s.v, by[k], s.count, k); }
      // frame of the screen and the sides of the island
      const s = new (shapes.build.and().constructor)(), c1 = shapes.build.cube();
      for (const [x, y, zz, sx, sy, sz] of this.boxes) s.add(c1, (p) => [p[0] * sx + x, 0, p[2] * sz + zz, p[1] * sy + y, ...p.slice(4)]);
      const [w0, n0, e0, s0] = this.rect, side = [[w0, n0], [w0, s0], [e0, s0], [e0, n0]].reverse();
      s.walls(side, 0, 0, { l0: -5.5, l1: 0, mat: shapes.M.STONE });
      make(s.v, [0, 0, 0, 1, 0.13, 0.17, 0.32, 0, 3, 0, 0, 1], s.count, 'static');
    }

    roadCells(set) { const d = this.roadData(); for (let i = 0; i < d.length; i += 9) { const a = d.subarray(i, i + 9), n = Math.ceil(Math.hypot(a[4] - a[1], a[6] - a[3]) / 50 / 0.5) || 1; for (let k = 0; k <= n; k++) { const x = (a[1] + ((a[4] - a[1]) * k) / n) / 50, z = (a[3] + ((a[6] - a[3]) * k) / n) / 50; for (const [p, q] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) set.add(Math.round((x + p) / 0.8) + ',' + Math.round((z + q) / 0.8)); } } }
    roadData() { if (!this.roads) { const s = atob(TC.roads), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); this.roads = new Int16Array(u.buffer); } return this.roads; }

    makeRoads() {
      const gl = this.gl, d = this.roadData(), n = d.length / 9, { gates, districts } = this.city, len = this.roadLen = new Float32Array(gates.length);
      for (let i = 0; i < n; i++) len[d[i * 9]] = Math.max(len[d[i * 9]], d[i * 9 + 8] / 50);
      const f = new Float32Array(n * 13); let h = 0;
      for (let i = 0; i < n; i++) { const o = i * 9, id = d[o], c = this.tint[districts[gates[id].d].id]; f.set([d[o + 1], d[o + 2], d[o + 3], d[o + 4], d[o + 5], d[o + 6], d[o + 7], d[o + 8], id, c[0], c[1], c[2], len[id]], i * 13); h++; }
      this.roadVao = gl.createVertexArray(); gl.bindVertexArray(this.roadVao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 1, 32], [4, 4, 36]].forEach(([l, s, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 52, o); gl.vertexAttribDivisor(l, 1); });
      this.roadCount = h;
    }

    // the houses never move, so their moon shadow is drawn only once
    makeShadow() {
      const gl = this.gl, N = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, N, N, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      const l = [-0.52, 0.74, 0.43], view = M4.look(l.map((v) => v * 200), [0, 0, 0], [0, 1, 0]); this.sun = M4.mul(M4.ortho(-128, 128, -78, 88, 60, 340), view); this.tShadow = t;
      gl.viewport(0, 0, N, N); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      const p = this.prog.shadow; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uSun, false, this.sun);
      for (const g of this.groups) { gl.bindVertexArray(g.vao); gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0, g.n); }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // the ground with its districts, painted once for each language
    paintPlan(name, font, rtl) {
      const W = 2048, [w0, n0, e0, s0] = this.rect, k = W / (e0 - w0), H = Math.round(k * (s0 - n0)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      const x = (v) => (v - w0) * k, z = (v) => (v - n0) * k;
      g.fillStyle = '#343c50'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#4d5a80'; g.lineWidth = 4; g.strokeRect(9, 9, W - 18, H - 18);
      const box = (a, b, w, h, r) => { g.beginPath(); g.roundRect(x(a), z(b), w * k, h * k, r * k); };
      for (const a of TC.areas) {
        const [r, gg, b] = hex(COLORS[a.id]).map((v) => Math.round(255 * Math.sqrt(v))), [ax, az, aw, ah] = a.rect;
        const X0 = X(ax - 0.5), Z0 = Z(az - 0.5), WW = aw * P, HH = ah * P;
        box(X0, Z0, WW, HH, 1.2); g.fillStyle = `rgb(${40 + r * 0.09 | 0},${46 + gg * 0.09 | 0},${62 + b * 0.09 | 0})`; g.fill(); g.strokeStyle = `rgba(${r},${gg},${b},.42)`; g.lineWidth = 2.4; g.stroke();
      }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const a of TC.areas) if (a.sign) {
        const [r, gg, b] = hex(COLORS[a.id]).map((v) => Math.round(255 * Math.sqrt(v))), size = (a.size || 3.4) * k; g.font = `600 ${size}px ${font}`; g.direction = rtl ? 'rtl' : 'ltr'; g.fillStyle = `rgba(${(r + 255) >> 1},${(gg + 255) >> 1},${(b + 255) >> 1},.8)`;
        g.fillText(name(a.id), x(X(a.sign[0])), z(Z(a.sign[1])));
      }
      // the plaza around the heart
      g.lineWidth = 3; for (const [r, al] of [[8.4, 0.5], [7.6, 0.25], [5.2, 0.4]]) { g.beginPath(); g.arc(x(X(35.5)), z(Z(20)), r * k, 0, 7); g.strokeStyle = `rgba(255,110,120,${al})`; g.stroke(); }
      const gl = this.gl; gl.deleteTexture(this.tPlan); const t = this.tPlan = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }

    resize() {
      const gl = this.gl, dpr = Math.min(window.devicePixelRatio || 1, 2), cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
      const most = 2560 * 1440, full = cw * ch * dpr * dpr, k = dpr * this.scale * Math.min(1, Math.sqrt(most / full));
      const w = Math.max(2, Math.round(cw * k)), h = Math.max(2, Math.round(ch * k)), key = w + 'x' + h + 'x' + this.samples;
      if (key === this.sizeKey) return; this.sizeKey = key; this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h;
      for (const f of this.owned || []) f(); this.owned = [];
      const own = (kind, o) => { this.owned.push(() => gl['delete' + kind](o)); return o; };
      const inner = this.half ? gl.R11F_G11F_B10F : gl.RGBA8, type = this.half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, fmt = this.half ? gl.RGB : gl.RGBA;
      const samples = Math.min(this.samples, gl.getParameter(gl.MAX_SAMPLES));
      this.fMain = own('Framebuffer', gl.createFramebuffer()); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fMain);
      const c = own('Renderbuffer', gl.createRenderbuffer()); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, inner, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
      const d = own('Renderbuffer', gl.createRenderbuffer()); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && this.half) { this.half = false; this.sizeKey = ''; this.resize(); return; }
      this.tMain = own('Texture', this.texture(w, h, inner, fmt, type, null, { linear: true })); this.fFlat = own('Framebuffer', this.target(this.tMain));
      this.bloom = []; let bw = w, bh = h; for (let i = 0; i < 5; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); const t = own('Texture', this.texture(bw, bh, inner, fmt, type, null, { linear: true })); this.bloom.push({ w: bw, h: bh, t, f: own('Framebuffer', this.target(t)) }); }
    }

    // ------------------------------------------------ the camera
    setCamera(cam) {
      const asp = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const eye = this.eye = [cam.x + Math.sin(cam.yaw) * cp * cam.dist, cam.y + sp * cam.dist, cam.z + Math.cos(cam.yaw) * cp * cam.dist];
      const v = M4.look(eye, [cam.x, cam.y, cam.z], [0, 1, 0]), pr = M4.persp(cam.fov, asp, Math.max(0.4, cam.dist * 0.02), 1400);
      // the side panel may cover a part of the picture: move the middle
      pr[8] = -(cam.shiftX || 0); pr[9] = -(cam.shiftY || 0);
      this.view = M4.mul(pr, v); this.inv = M4.inv(this.view); this.right = [v[0], v[4], v[8]]; this.up = [v[1], v[5], v[9]]; this.fov = cam.fov;
    }
    project(x, y, z) { const m = this.view, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5, 0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5, w]; }
    ray(px, py) { const m = this.inv, a = px * 2 - 1, b = 1 - py * 2, f = (d) => { const w = m[3] * a + m[7] * b + m[11] * d + m[15]; return [(m[0] * a + m[4] * b + m[8] * d + m[12]) / w, (m[1] * a + m[5] * b + m[9] * d + m[13]) / w, (m[2] * a + m[6] * b + m[10] * d + m[14]) / w]; }, p = f(-1), q = f(1), l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); return { o: p, d: [(q[0] - p[0]) / l, (q[1] - p[1]) / l, (q[2] - p[2]) / l] }; }
    ground(px, py) { const { o, d } = this.ray(px, py); if (d[1] > -0.02) return null; const t = -o[1] / d[1]; return [o[0] + d[0] * t, o[2] + d[2] * t]; }

    // which building is under the finger?
    find(px, py, grow = 0) {
      const { o, d } = this.ray(px, py); let best = 1e9, hit = null;
      const box = (x, z, w, dd, h, y, what) => { let t0 = 0, t1 = 1e9; const lo = [x - w, y, z - dd], hi = [x + w, y + h, z + dd]; for (let k = 0; k < 3; k++) { const a = (lo[k] - o[k]) / d[k], b = (hi[k] - o[k]) / d[k]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } if (t0 <= t1 && t0 < best) { best = t0; hit = what; } };
      const B = this.board; box(0, B[2] + 0.3, B[0], 0.3, B[3], B[1], { kind: 'lamp' });
      if (hit) { const x = o[0] + d[0] * best, y = o[1] + d[1] * best, c = Math.floor((x / B[0] * 0.5 + 0.5) * 32), r = 31 - Math.floor(((y - B[1]) / B[3]) * 32); hit.id = Math.min(1023, Math.max(0, r * 32 + c)); }
      this.spots.forEach((s, i) => { if (s) box(s.x, s.z, s.r + grow, s.r + grow, s.h, 0, { kind: 'gate', id: i }); });
      for (let i = 0; i < 512; i++) { const [x, z] = plan.tower(i); box(x, z, 0.62 + grow * 0.3, 0.68 + grow * 0.3, 3.8, 0, { kind: 'tower', id: i }); }
      for (let i = 0; i < 256; i++) { const [x0, z0] = plan.house(i, 0); if (Math.abs(x0 + 1.3 - (o[0] - o[1] / d[1] * d[0])) > 9 && d[1] < 0) continue; for (let b = 0; b < 8; b++) { const [x, z] = plan.house(i, b); box(x, z, 0.38, 0.4, 0.95, 0, { kind: 'house', id: i, bit: b }); } }
      box(X(35.5), Z(20), 3, 3, 3, 0, { kind: 'heart' }); box(X(35.5), Z(20), 1.3, 1.3, 17.6, 0, { kind: 'heart' });
      if (hit && d[1] < 0 && best > -o[1] / d[1] + 0.5) return null;
      return hit;
    }
    place(hit) { if (hit.kind === 'gate') { const s = this.spots[hit.id]; return s ? [s.x, s.h, s.z] : null; } if (hit.kind === 'tower') { const p = plan.tower(hit.id); return [p[0], 3.8, p[1]]; } if (hit.kind === 'house') { const p = plan.house(hit.id, hit.bit); return [p[0], 0.9, p[1]]; } if (hit.kind === 'lamp') { const p = plan.lamp(hit.id); return [p[0], p[1], p[2] + 0.6]; } return [X(35.5), 17, Z(20)]; }
    setPick(hit) { this.pick = !hit ? -1 : hit.kind === 'gate' ? hit.id : hit.kind === 'tower' ? 100000 + hit.id : hit.kind === 'house' ? 200000 + hit.id : hit.kind === 'heart' ? this.heart : -1; }

    // ------------------------------------------------ lightning and smoke
    strike(x, y, z) {
      const pts = [[x + (Math.random() - 0.5) * 30, 95, z - 10 - Math.random() * 20]], n = 26; for (let i = 1; i <= n; i++) { const t = i / n, a = pts[0], w = (1 - t) * 5.5 * (0.35 + t); pts.push([a[0] + (x - a[0]) * t + (Math.random() - 0.5) * w * 1.6, a[1] + (y - a[1]) * t, a[2] + (z - a[2]) * t + (Math.random() - 0.5) * w]); }
      const arms = []; for (let k = 0; k < 6; k++) { const s = 4 + ((Math.random() * 16) | 0), p = [pts[s]]; let dx = (Math.random() - 0.5) * 5, dz = (Math.random() - 0.5) * 4; for (let i = 0; i < 6; i++) { const q = p[p.length - 1]; p.push([q[0] + dx + (Math.random() - 0.5) * 2.4, q[1] - 2.2 - Math.random() * 1.6, q[2] + dz + (Math.random() - 0.5) * 2]); } arms.push(p); }
      this.bolts.push({ t: 0, pts, arms }); this.flash = 1.5;
      for (let k = 0; k < 46; k++) { const a = Math.random() * 6.28, v = 2 + Math.random() * 9; this.sparks.push({ x, y, z, vx: Math.cos(a) * v, vy: 3 + Math.random() * 10, vz: Math.sin(a) * v, t: 0, life: 0.5 + Math.random() * 1.1 }); }
    }
    drawFx(dt, time, smoke, beams) {
      const v = [], add = (x, y, z, s, r, g, b, a) => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) v.push(x, y, z, r, g, b, a, i, j, s); };
      this.flash *= Math.exp(-dt * 5.5);
      for (const b of this.bolts) { b.t += dt; const k = Math.exp(-b.t * 6) * (0.6 + 0.4 * Math.sin(b.t * 70)) * 5; const line = (p, w, e) => { for (let i = 0; i + 1 < p.length; i++) { const a = p[i], c = p[i + 1], n = Math.ceil(Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) / (w * 0.55)); for (let q = 0; q < n; q++) { const t = q / n; add(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t, w, 0.55 * e, 0.68 * e, 1.1 * e, 1); } } }; line(b.pts, 0.5, k * 1.5); for (const a of b.arms) line(a, 0.34, k * 0.55); }
      this.bolts = this.bolts.filter((b) => b.t < 0.8);
      for (const s of this.sparks) { s.t += dt; s.vy -= 22 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < 0.05) { s.y = 0.05; s.vy *= -0.35; s.vx *= 0.6; s.vz *= 0.6; } const k = Math.max(0, 1 - s.t / s.life); add(s.x, s.y, s.z, 0.12, 5 * k, 2.6 * k, 0.8 * k, 1); }
      this.sparks = this.sparks.filter((s) => s.t < s.life);
      for (const [x, y, z, r, g, b, k] of beams) for (let i = 0; i < 22; i++) add(x, y + i * 0.75, z, 0.55 + i * 0.03, r * k * (1 - i / 22), g * k * (1 - i / 22), b * k * (1 - i / 22), 1);
      for (const [x, y, z, seed] of smoke) for (let i = 0; i < 9; i++) { const t = (time * 0.22 + i / 9 + seed) % 1, w = Math.sin(i * 7.1 + seed * 9) * t; add(x + w * 1.2 + t * 1.6, y + t * 5.5, z + Math.cos(i * 5.3) * t * 0.8, 0.35 + t * 1.5, 0.10, 0.11, 0.15, -0.5 * (1 - t) * Math.min(1, t * 6)); if (i < 3) { const f = (time * 1.6 + i / 3 + seed) % 1; add(x + Math.sin(i * 4 + time * 5) * 0.16, y - 0.1 + f * 0.8, z + 0.2, 0.32 * (1 - f * 0.6), 2.4 * (1 - f), 0.75 * (1 - f), 0.12, 1); } }
      if (!v.length) return;
      const gl = this.gl, p = this.prog.fx; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uView, false, this.view); gl.uniform3fv(p.u.uRight, this.right); gl.uniform3fv(p.u.uUp, this.up);
      gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, v.length / 10);
    }

    // screen: 1024 color numbers, dead: which lamps are broken
    setScreen(screen, dead, dt) {
      const k = 1 - Math.exp(-dt * 26), s = this.pixSoft, o = this.pixData; let lit = 0; for (let i = 0; i < 1024; i++) if (screen[i]) lit++;
      this.shine = (this.shine || 1) + (1 / (1 + (1.5 * lit) / 1024) - (this.shine || 1)) * k; // a screen full of light would blind the camera
      for (let i = 0; i < 1024; i++) { const c = INK[screen[i] & 7]; for (let q = 0; q < 3; q++) { const j = i * 3 + q; s[j] += (c[q] - s[j]) * k; o[i * 4 + q] = Math.min(255, s[j] * 255 * this.shine); } o[i * 4 + 3] = dead[i] ? 255 : 0; }
    }

    common(p) {
      const gl = this.gl, u = p.u, f = this.focus; gl.useProgram(p.p);
      if (u.uView) gl.uniformMatrix4fv(u.uView, false, this.view); if (u.uInv) gl.uniformMatrix4fv(u.uInv, false, this.inv); if (u.uSun) gl.uniformMatrix4fv(u.uSun, false, this.sun);
      if (u.uEye) gl.uniform3fv(u.uEye, this.eye); if (u.uTime) gl.uniform1f(u.uTime, this.time); if (u.uFlash) gl.uniform1f(u.uFlash, this.flash); if (u.uPick) gl.uniform1f(u.uPick, this.pick); if (u.uFast) gl.uniform1f(u.uFast, this.fast); if (u.uRed) gl.uniform1f(u.uRed, this.red);
      if (u.uFocus) gl.uniform4f(u.uFocus, f.x, f.z, f.w, f.d); if (u.uFocusK) gl.uniform1f(u.uFocusK, f.k); if (u.uRing) gl.uniform4f(u.uRing, X(35.5), Z(20), this.ring.r, this.ring.k);
      if (u.uBoard) gl.uniform4fv(u.uBoard, this.board); if (u.uRect) gl.uniform4fv(u.uRect, this.rect); if (u.uPx) gl.uniform1f(u.uPx, (2 * Math.tan(this.fov / 2)) / this.h); if (u.uTexel) gl.uniform1f(u.uTexel, 1);
      const units = { uNet: this.tNet, uRom: this.tRom, uRam: this.tRam, uPix: this.tPix, uPlan: this.tPlan, uGlow: this.tGlow, uShadow: this.tShadow };
      Object.keys(units).forEach((k, i) => { if (!u[k]) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, units[k]); gl.uniform1i(u[k], i); });
    }

    draw(time, dt, { smoke = [], beams = [] } = {}) {
      const gl = this.gl; this.time = time; this.resize();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tNet); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, this.netH, gl.RGBA, gl.FLOAT, this.netData);
      gl.bindTexture(gl.TEXTURE_2D, this.tRom); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 32, 16, gl.RGBA, gl.UNSIGNED_BYTE, this.romData);
      gl.bindTexture(gl.TEXTURE_2D, this.tRam); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, this.ramData);
      gl.bindTexture(gl.TEXTURE_2D, this.tPix); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 32, 32, gl.RGBA, gl.UNSIGNED_BYTE, this.pixData); gl.generateMipmap(gl.TEXTURE_2D);

      // light on the streets
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fGlow); gl.viewport(0, 0, this.GW, this.GH); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      this.common(this.prog.splat); for (const g of this.groups) if (g.order !== 'static' && g.order !== 'tree' && g.order !== 'leg') { gl.bindVertexArray(g.vao); gl.drawArraysInstanced(gl.POINTS, 0, 1, g.n); }

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fMain); gl.viewport(0, 0, this.w, this.h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      this.common(this.prog.house); for (const g of this.groups) { gl.bindVertexArray(g.vao); gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0, g.n); }
      gl.bindVertexArray(this.empty);
      this.common(this.prog.board); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.common(this.prog.ground); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.common(this.prog.sky); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      this.common(this.prog.road); gl.bindVertexArray(this.roadVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.roadCount);
      this.drawFx(dt, time, smoke, beams);
      gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fMain); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fFlat); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fMain); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      gl.bindVertexArray(this.empty); gl.activeTexture(gl.TEXTURE0);
      const pass = (p, src, sw, sh, dst, dw, dh) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.viewport(0, 0, dw, dh); gl.useProgram(p.p); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(p.u.uTex, 0); if (p.u.uStep) gl.uniform2f(p.u.uStep, 1 / sw, 1 / sh); };
      const B = this.bloom, D = this.prog.down, U = this.prog.up;
      B.forEach((b, i) => { const s = i ? B[i - 1] : { t: this.tMain, w: this.w, h: this.h }; pass(D, s.t, s.w, s.h, b.f, b.w, b.h); gl.uniform1f(D.u.uFirst, i ? 0 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3); });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = B.length - 1; i > 0; i--) { pass(U, B[i].t, B[i].w, B[i].h, B[i - 1].f, B[i - 1].w, B[i - 1].h); gl.uniform1f(U.u.uK, 0.75); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.disable(gl.BLEND);
      const F = this.prog.final; pass(F, this.tMain, 1, 1, null, this.w, this.h); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B[0].t); gl.uniform1i(F.u.uBloom, 1); gl.uniform1f(F.u.uTime, time); gl.uniform1f(F.u.uDim, this.dim); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0);
    }
  }

  root.TC.Renderer = Renderer;
  root.TC.COLORS = COLORS;
  root.TC.INK = INK;
})(typeof self !== 'undefined' ? self : globalThis);
