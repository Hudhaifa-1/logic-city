// All the shaders. Night, moonlight from the front left, and everything else comes from the signals.
(function (root) {
  const head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`;
  const world = `
uniform vec3 uEye; uniform vec4 uFocus; uniform float uFocusK, uTime, uFlash; uniform vec4 uRing;
uniform mat4 uSun; uniform sampler2DShadow uShadow; uniform sampler2D uGlow;
const vec3 MOON = normalize(vec3(-.52, .74, .43));
const vec3 HORIZON = vec3(.020, .029, .060);
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// how much light a place keeps while the tour looks at one part of the city
float focus(vec2 p) { vec2 d = abs(p - uFocus.xy) - uFocus.zw; float s = length(max(d, 0.)) ; return mix(1., .2 + .8 * exp(-s * .16), uFocusK); }
vec2 glowUv(vec2 p) { return p / vec2(250., 180.) + .5; }
vec3 glow(vec2 p) { return texture(uGlow, glowUv(p)).rgb; }
float shade(vec3 p) { vec4 s = uSun * vec4(p, 1.); vec3 q = s.xyz * .5 + .5; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return 1.; return texture(uShadow, vec3(q.xy, q.z - .0007)); }
vec3 ring(vec2 p) { float d = length(p - uRing.xy) - uRing.z; return vec3(1., .32, .34) * uRing.w * (exp(-abs(d) * .55) + .35 * exp(-max(-d, 0.) * .06) * step(d, 0.)); }
vec3 fog(vec3 c, vec3 p) { float d = distance(p, uEye), f = 1. - exp(-max(d - 120., 0.) * .0021); return mix(c, HORIZON, f * .75); }
`;
  // what is this house doing right now?
  const state = `
uniform highp sampler2D uNet, uRom, uRam;
uniform float uRed;
const vec3 RED = vec3(1., .075, .035);
bool wrong(vec4 n) { return n.w < -1.5; }          // a light that a healthy city would not show
vec4 net(int id) { vec4 n = texelFetch(uNet, ivec2(id & 63, id >> 6), 0); if (n.w > -1.5) n.xy *= 1. - .78 * uRed; return n; }
`;

  root.TC = root.TC || {};
  root.TC.shaders = {
    house: [head + world + state + `
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aNor; layout(location=2) in vec2 aUv;
layout(location=3) in vec4 iPos; layout(location=4) in vec4 iCol; layout(location=5) in vec4 iSrc;
uniform mat4 uView; uniform float uPick;
out vec3 vP, vN; out vec2 vUv; flat out vec4 vCol; flat out vec4 vS; flat out float vMat, vH, vKind; flat out uint vBits; out float vTop;
void main() {
  int kind = int(iSrc.x), id = int(iSrc.y); float h = iPos.w, size = iSrc.w;
  vS = vec4(0.); vBits = 0u;                       // on, activity, broken, picked
  if (kind == 0) { vec4 n = net(id); vS = vec4(max(n.x, 0.), max(n.w, 0.), n.w < 0. ? 1. : 0., 0.); }
  else if (kind == 1) { vec4 t = texelFetch(uRom, ivec2(id & 31, id >> 5), 0); vBits = uint(t.x * 255. + .5) | (uint(t.y * 255. + .5) << 8); vS = vec4(t.z * (1. - .5 * uRed), t.z, step(.8, t.w), 0.); }
  else if (kind == 2) { vec4 t = texelFetch(uRam, ivec2(id & 15, id >> 4), 0); int b = int(iSrc.z); vS = vec4(float((int(t.x * 255. + .5) >> b) & 1), t.y, float((int(t.z * 255. + .5) >> b) & 1), 0.); vS.x *= 1. - .6 * uRed; }
  if (kind < 3 && abs(uPick - float(kind * 100000 + id)) < .5) vS.w = 1.;
  vCol = iCol; bool red = kind == 0 && wrong(net(id));
  if (kind == 1) { float w = texelFetch(uRom, ivec2(id & 31, id >> 5), 0).w; red = w > .3 && w < .7; }
  if (kind == 2) red = ((int(texelFetch(uRam, ivec2(id & 15, id >> 4), 0).w * 255. + .5) >> int(iSrc.z)) & 1) == 1;
  if (red) { vCol.rgb = RED; vS = vec4(1., 1., 0., vS.w); if (kind == 1) vBits = 0xffffu; }
  vec3 p = vec3(aPos.x * size, aPos.y * h + aPos.w * size, aPos.z * size);
  float r = kind == 3 ? iSrc.z : 0.; float c = cos(r), s = sin(r);
  p.xz = mat2(c, s, -s, c) * p.xz; vN = aNor.xyz; vN.xz = mat2(c, s, -s, c) * vN.xz;
  if (kind == 3 && aNor.w == 8.) { float w = sin(uTime * .9 + iPos.x * .7 + iPos.z) * .03 * p.y; p.x += w; }
  vP = p + iPos.xyz; vUv = vec2(aUv.x * size, aPos.y * h + aPos.w * size); vMat = aNor.w; vH = h; vKind = iSrc.x; vTop = vUv.y / max(h, .01);
  if (vMat == 7.) vUv = aUv;
  gl_Position = uView * vec4(vP, 1.);
}`, head + world + `
in vec3 vP, vN; in vec2 vUv; flat in vec4 vCol; flat in vec4 vS; flat in float vMat, vH, vKind; flat in uint vBits; in float vTop;
layout(location=0) out vec4 o;
void main() {
  vec3 N = normalize(vN), V = normalize(uEye - vP); if (dot(N, V) < 0.) N = -N;
  float on = vS.x, busy = vS.y, dead = vS.z; int m = int(vMat + .5);
  vec3 tint = vCol.rgb, alb = mix(vec3(.165, .185, .24), tint * .42, .34), emit = vec3(0.);
  float gloss = .25;
  if (m == 0 && vKind < 2.5) {
    // windows
    if (vKind > .5 && vKind < 1.5) {                 // a library tower: 2 x 8 windows, the bits of one order
      float w = 1.2, x = mod(vUv.x, w) / w, y = (vUv.y - .2) / (vH - .35) * 8.;
      vec2 c = vec2(floor(x * 2.), floor(y)), f = vec2(fract(x * 2.), fract(y));
      vec2 fw = fwidth(vec2(x * 2., y)); float k = smoothstep(.9, .35, max(fw.x, fw.y));
      float in1 = smoothstep(.16 - fw.x, .16 + fw.x, f.x) * smoothstep(.84 + fw.x, .84 - fw.x, f.x) * smoothstep(.2 - fw.y, .2 + fw.y, f.y) * smoothstep(.8 + fw.y, .8 - fw.y, f.y);
      float ok = step(0., y) * step(y, 8.);
      uint b = uint(c.x) * 8u + uint(clamp(7. - c.y, 0., 7.));
      float lit = float((vBits >> b) & 1u); uint v = vBits - ((vBits >> 1u) & 0x5555u); v = (v & 0x3333u) + ((v >> 2u) & 0x3333u); v = (v + (v >> 4u)) & 0x0f0fu; float mean = float((v + (v >> 8u)) & 31u) / 16. * .4;
      float e = mix(mean, in1 * lit, k) * ok * (1. - dead);
      alb = mix(alb, vec3(.02), in1 * k * ok * .7);
      alb = mix(alb, alb * vec3(1.45, 1.08, .78), .8); emit += mix(vec3(1., .66, .3), tint, .35) * e * (.42 + 5. * on);
    } else if (vKind < .5) {
      vec2 cell = vec2(.3, .42), g = vUv / cell; vec2 id = floor(g), f = fract(g), fw = fwidth(g); float k = smoothstep(.85, .3, max(fw.x, fw.y));
      float in1 = smoothstep(.2 - fw.x, .2 + fw.x, f.x) * smoothstep(.8 + fw.x, .8 - fw.x, f.x) * smoothstep(.24 - fw.y, .24 + fw.y, f.y) * smoothstep(.82 + fw.y, .82 - fw.y, f.y);
      in1 *= step(.18, vUv.y) * step(vUv.y, vH - .12);
      float r = hash(id + vCol.w * 91.7), few = step(.9, r) * .55 * (1. - dead), many = step(.16, r) * (.55 + .6 * hash(id * 1.7 + vCol.w));
      float lit = mix(few, many, on * (1. - dead)), mean = mix(.035, .40, on * (1. - dead)) * .42;
      vec3 warm = mix(vec3(1., .74, .42), tint, .3 + .5 * on);
      alb = mix(alb, vec3(.03, .04, .06), in1 * k * .65);
      emit += warm * mix(mean * step(.1, vUv.y), in1 * lit, k) * (.55 + 1.15 * on + .9 * busy);
      gloss = mix(.25, .9, in1 * k);
    }
  } else if (m == 1) {                               // roofs: dark, with fine seams
    vec2 g = vP.xz * 3.; vec2 f = abs(fract(g) - .5), fw = fwidth(g); float k = smoothstep(.8, .2, max(fw.x, fw.y));
    alb *= .78 + .22 * hash(floor(g)) * k; alb *= 1. - .35 * k * smoothstep(.5 - fw.x * 1.5, .5, max(f.x, f.y));
    emit += tint * (.10 * on + .05 * busy) * (1. - dead);
  } else if (m == 2) {                               // the shining edge
    float e = (.05 + 1.35 * on + .7 * busy) * (1. - dead); alb = mix(alb, tint * .5, .5); emit += tint * e; emit += vec3(1., .12, .05) * dead * (.55 + .45 * sin(uTime * 7. + vCol.w * 30.));
  } else if (m == 3) { alb = vKind > 2.5 ? vec3(.10, .115, .155) : vec3(.17, .18, .21); gloss = .4; }
  else if (m == 4) {                                 // lanterns
    float e = vKind > 1.5 && vKind < 2.5 ? on * (1. - dead) * (.95 + 1.8 * busy) + .015 : (on * 2.4 + busy * .9 + .03) * (1. - dead);
    alb = tint * .12; emit += (vKind > 1.5 && vKind < 2.5 ? mix(tint, vec3(1., .70, .34), .82) : mix(tint, vec3(1., .92, .8), .28)) * e;
  } else if (m == 5) { alb = mix(vec3(.15, .17, .235), tint * .35, .18); }
  else if (m == 7) { alb = mix(vec3(.26, .15, .17), vec3(.12, .20, .30), smoothstep(.25, .75, vCol.w)) * (.75 + .5 * fract(vCol.w * 7.3)) * (.82 + .18 * step(.5, fract(vUv.y * 7.))); emit += vec3(1., .12, .05) * dead * .5; }
  else if (m == 8) { alb = mix(vec3(.045, .15, .125), vec3(.10, .21, .12), vCol.w); }
  else if (m == 9) { alb = vec3(.62, .43, .20); gloss = 1.2; }

  if (vCol.r > .99 && vCol.g < .08) emit = vec3(1., .13, .06) * emit.r * .8;   // a wrong light is red all over
  float moon = max(dot(N, MOON), 0.) * shade(vP + N * .06);
  float low = exp(-vP.y * .55), sky = .5 + .5 * N.y;
  vec3 near = glow(vP.xz + N.xz * .8);
  vec3 c = alb * (moon * vec3(.50, .66, .98) * .95 + mix(vec3(.045, .05, .085), vec3(.085, .12, .20), sky) * (1. - .55 * low * (1. - N.y)) + uFlash * vec3(1.3, 1.5, 2.2));
  c += alb * near * (N.y > .7 ? .8 : 2.6) * exp(-max(vP.y - .2, 0.) * .42);
  vec3 H = normalize(MOON + V); c += vec3(.7, .85, 1.2) * pow(max(dot(N, H), 0.), 50.) * gloss * moon * .6;
  float fres = pow(1. - max(dot(N, V), 0.), 4.); c += vec3(.12, .16, .32) * fres * gloss * .6;
  c += ring(vP.xz) * .18 * (m == 2 ? 3. : 1.);
  float keep = focus(vP.xz);
  c = (c + emit * (1. + vS.w * .5)) * keep;
  if (vS.w > .5) c += mix(tint, vec3(1.), .4) * (.10 + .10 * sin(uTime * 5.)) * (1. + 3. * fres);
  o = vec4(fog(c, vP), 1.);
}`],

    shadow: [head + `
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aNor;
layout(location=3) in vec4 iPos; layout(location=5) in vec4 iSrc; uniform mat4 uSun;
void main() { float r = int(iSrc.x) == 3 ? iSrc.z : 0., c = cos(r), s = sin(r); vec3 p = vec3(aPos.x * iSrc.w, aPos.y * iPos.w + aPos.w * iSrc.w, aPos.z * iSrc.w); p.xz = mat2(c, s, -s, c) * p.xz; gl_Position = uSun * vec4(p + iPos.xyz, 1.); }`,
    head + `void main() {}`],

    // the light that windows and lanterns throw on the streets, seen from above
    splat: [head + state + `
layout(location=3) in vec4 iPos; layout(location=4) in vec4 iCol; layout(location=5) in vec4 iSrc;
out vec3 vC; uniform float uTexel;
void main() {
  int kind = int(iSrc.x), id = int(iSrc.y); float e = 0., r = 3.4;
  vec3 tint = iCol.rgb;
  if (kind == 0) { vec4 n = net(id); e = wrong(n) ? 1. : n.w < 0. ? 0. : n.x * .55 + n.w * .5; if (wrong(n)) tint = RED; }
  else if (kind == 1) { vec4 t = texelFetch(uRom, ivec2(id & 31, id >> 5), 0); bool red = t.w > .3 && t.w < .7; e = red ? 2. : t.z * 1.6 * (1. - t.w) + .05; if (red) tint = RED; r = 3.; }
  else if (kind == 2) { vec4 t = texelFetch(uRam, ivec2(id & 15, id >> 4), 0); int b = int(iSrc.z); e = float((int(t.x * 255. + .5) >> b) & 1) * (.16 + t.y * .5) * (1. - .6 * uRed); if (((int(t.w * 255. + .5) >> b) & 1) == 1) { e = 1.4; tint = RED; } r = 1.8; }
  vC = tint * e; gl_Position = vec4(iPos.x / 125., iPos.z / 90., 0., 1.); gl_PointSize = 2. * r / uTexel; if (e < .004) gl_Position = vec4(9.);
}`, head + `in vec3 vC; out vec4 o; void main() { vec2 p = gl_PointCoord * 2. - 1.; float d = dot(p, p); if (d > 1.) discard; float k = 1. - d; o = vec4(vC * k * k * .34, 1.); }`],

    ground: [head + `
uniform mat4 uView; uniform vec4 uRect; out vec3 vP;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vP = vec3(mix(uRect.x, uRect.z, c.x), 0., mix(uRect.y, uRect.w, c.y)); gl_Position = uView * vec4(vP, 1.); }`,
    head + world + `
in vec3 vP; out vec4 o; uniform sampler2D uPlan, uPix; uniform vec4 uBoard; uniform vec4 uRect;
void main() {
  vec2 uv = (vP.xz - uRect.xy) / (uRect.zw - uRect.xy); vec4 plan = texture(uPlan, uv);
  vec3 base = plan.rgb * plan.rgb; vec3 V = normalize(uEye - vP); float d = distance(uEye, vP);
  // paving stones, only from near
  vec2 g = vP.xz / .75; vec2 f = abs(fract(g) - .5), fw = fwidth(g); float k = smoothstep(.55, .12, max(fw.x, fw.y));
  base *= mix(1., (.86 + .28 * hash(floor(g))) * (1. - .28 * smoothstep(.5 - fw.x * 1.4, .5, max(f.x, f.y))), k);
  float wet = noise(vP.xz * .35) * .6 + noise(vP.xz * 1.3) * .4;
  float moon = shade(vP) * MOON.y;
  vec3 c = base * (moon * vec3(.55, .70, 1.0) * .95 + vec3(.075, .10, .165) + uFlash * vec3(1.3, 1.5, 2.2));
  vec3 near = glow(vP.xz); c += (base * 2.6 + .030) * near;
  // the big screen shines on the wet ground
  vec3 R = reflect(-V, vec3(0, 1, 0)); float t = (uBoard.z - vP.z) / min(R.z, -.001);
  if (vP.z > uBoard.z) { vec3 h = vP + R * t; vec2 q = vec2(h.x / uBoard.x * .5 + .5, (h.y - uBoard.y) / uBoard.w); float rough = 1.5 + t * .035 + wet * 1.6;
    vec2 e = smoothstep(vec2(-.02 - .02 * rough), vec2(.02 * rough), q) * smoothstep(vec2(1.02 + .02 * rough), vec2(1. - .02 * rough), q);
    vec3 px = textureLod(uPix, vec2(q.x, 1. - q.y), rough).rgb; float fr = .05 + .95 * pow(1. - max(V.y, 0.), 4.);
    c += px * e.x * e.y * (.10 + fr * 1.2) * (.55 + .75 * wet) * exp(-t * .008);
    float l = length(vec2(max(abs(vP.x) - uBoard.x, 0.), vP.z - uBoard.z)); c += base * textureLod(uPix, vec2(.5), 5.).rgb * 15. * exp(-l * .055);
  }
  c += plan.a * vec3(0.); c += ring(vP.xz) * .34;
  o = vec4(fog(c * focus(vP.xz), vP), 1.);
}`],

    // roads: thin lines that never get thinner than a pixel, with the signal running along them
    road: [head + state + `
layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec2 aD; layout(location=3) in float aNet; layout(location=4) in vec4 aTint;
uniform mat4 uView; uniform vec3 uEye; uniform float uPx, uPick; out vec2 vQ; out float vD; out vec3 vP; flat out vec4 vS; flat out vec4 vTint; flat out float vK, vLen, vPick;
void main() {
  vec3 a = aA / 50., b = aB / 50., dir = normalize(b - a); bool wall = abs(dir.y) > .5 || a.y > 1.;
  vec3 side = normalize(cross(dir, wall ? vec3(0, 0, 1) : vec3(0, 1, 0))); vec2 q = vec2(gl_VertexID & 1, (gl_VertexID >> 1) * 2 - 1);
  vec3 p = mix(a, b, q.x); float px = distance(p, uEye) * uPx, w = max(.12, px * .85);
  p += side * q.y * w + dir * (q.x * 2. - 1.) * .02; vP = p; vQ = vec2(q.y, w); vK = .12 / w; vD = mix(aD.x, aD.y, q.x) / 50.;
  int id = int(aNet + .5); vS = net(id); vTint = aTint; vLen = aTint.w; vPick = abs(uPick - float(id)) < .5 ? 1. : 0.;
  if (wrong(vS)) { vTint.rgb = RED * 1.5; vS = vec4(1., 1., 1., 0.); }
  gl_Position = uView * vec4(p, 1.);
}`, head + world + `
in vec2 vQ; in float vD; in vec3 vP; flat in vec4 vS; flat in vec4 vTint; flat in float vK, vLen, vPick; out vec4 o; uniform float uFast;
void main() {
  float x = abs(vQ.x) * vQ.y, aa = fwidth(x) + 1e-4;
  float core = 1. - smoothstep(.034 - aa * .5, .034 + aa * .5, x), halo = exp(-x * 30.) * .55;
  float far = smoothstep(.9, .35, vK); float line = mix(core + halo, 1. - .4 * abs(vQ.x), far), power = mix(1., pow(vK, .72) * .8, far);
  float at = vS.z * (vLen + 1.), on = max(vD <= at ? vS.x : vS.y, 0.), busy = max(vS.w, 0.) * uFast;
  float run = vS.z < 1. ? exp(-pow((vD - at) / 1.1, 2.)) + .5 * exp(-max(at - vD, 0.) * .35) * step(vD, at) : 0.; run *= abs(vS.x - vS.y) * (1. - uFast);
  // at full speed the signals become traffic
  float s = fract((vD - uTime * 9.) / 5.5 + hash(vec2(vTint.w, 3.))), car = (exp(-pow((s - .5) * 22., 2.)) + .4 * smoothstep(.2, .5, s) * step(s, .5)) * busy * (1. - far);
  vec3 col = vTint.rgb * (on * .62 + busy * .5) + mix(vTint.rgb, vec3(1.), .55) * (run * 2.6 + car * 1.5) + mix(vTint.rgb, vec3(1.), .5) * vPick * (.55 + .25 * sin(uTime * 5.));
  float bed = mix(core, .8, far) * .5 * mix(1., power, far);
  float keep = focus(vP.xz); col *= line * power * keep;
  vec3 bedc = mix(vec3(.10, .13, .20), vTint.rgb * .16, .4) * keep;
  o = vec4(col + bedc * bed, bed);
}`],

    board: [head + `
uniform mat4 uView; uniform vec4 uBoard; out vec2 vUv; out vec3 vP;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vUv = vec2(c.x, 1. - c.y); vP = vec3((c.x * 2. - 1.) * uBoard.x, uBoard.y + c.y * uBoard.w, uBoard.z + .56); gl_Position = uView * vec4(vP, 1.); }`,
    head + world + `
in vec2 vUv; in vec3 vP; out vec4 o; uniform sampler2D uPix;
void main() {
  vec2 g = vUv * 32., f = fract(g) - .5, fw = fwidth(g); float k = smoothstep(.75, .3, max(fw.x, fw.y));
  vec4 t = texelFetch(uPix, ivec2(clamp(g, vec2(0.), vec2(31.))), 0);
  vec2 q = abs(f) - .27; float d = length(max(q, 0.)) - .13, aa = fw.x; float bulb = 1. - smoothstep(-aa, aa, d);
  float hot = exp(-dot(f, f) * 7.), rimd = smoothstep(-.09, 0., d) * bulb;
  vec3 V = normalize(uEye - vP); vec3 off = vec3(.030, .036, .062) * (1. + 1.6 * max(0., -f.y - f.x)) + rimd * .02;
  vec3 lamp = off * bulb + t.rgb * bulb * (.75 + 1.1 * hot) + t.rgb * (1. - bulb) * .16 * exp(-max(d, 0.) * 5.);
  if (t.a > .5) lamp = vec3(.25, .01, .005) * bulb * (.6 + .4 * sin(uTime * 6.));
  vec3 c = vec3(.012, .015, .028) + lamp;
  c = mix(t.rgb * .78 + vec3(.022, .027, .046), c, k);
  c += uFlash * vec3(.05, .06, .09); o = vec4(fog(c * mix(1., focus(vP.xz), .8), vP), 1.);
}`],

    sky: [head + `out vec2 vQ; void main() { vQ = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1.; gl_Position = vec4(vQ, .99999, 1.); }`,
    head + world + `
in vec2 vQ; out vec4 o; uniform mat4 uInv; uniform vec4 uRect; uniform sampler2D uPix; uniform vec4 uBoard;
vec3 dusk(vec3 d) { return HORIZON * 1.15 + vec3(.115, .046, .072) * (.4 + .6 * smoothstep(-.6, 1., -d.x)); }
vec3 dome(vec3 d, bool water) {
  float h = max(d.y, 0.); vec3 c = mix(HORIZON * 1.25, vec3(.007, .012, .036), 1. - exp(-h * 3.6));
  vec3 mist = dusk(d); c = mix(c, mist, exp(-h * 9.));
  if (!water) {                                      // soft northern lights, and far hills
    float az = atan(d.x, -d.z), a = noise(vec2(az * 2.6 + uTime * .012, h * 2.)) * noise(vec2(az * 7. - uTime * .02, 3.)); c += vec3(.02, .15, .13) * a * smoothstep(.10, .24, h) * exp(-max(h - .24, 0.) * 7.);
  }
  vec2 s = d.xz / (d.y + .35) * 46.; vec2 i = floor(s); float r = hash(i); if (r > .955 && !water) { vec2 q = fract(s) - .5 - (vec2(hash(i + 3.), hash(i + 9.)) - .5) * .6; c += vec3(.75, .85, 1.1) * exp(-dot(q, q) * 130.) * (r - .95) * 22. * smoothstep(.02, .2, d.y) * (.75 + .25 * sin(uTime * 2. + r * 900.)); }
  vec3 M = normalize(vec3(.46, .27, -.84)); float m = dot(d, M); c += (water ? vec3(.20, .215, .26) * smoothstep(.985, 1., m) * smoothstep(.985, 1., m) : vec3(.95, .93, .86) * smoothstep(.99926, .99936, m) * (.8 - .22 * noise(d.xy * 90.))) + vec3(.13, .15, .24) * pow(max(m, 0.), 220.) + vec3(.03, .035, .06) * pow(max(m, 0.), 18.) * smoothstep(.0, .12, h);
  if (!water) { float az = atan(d.x, -d.z), ridge = .010 + .034 * noise(vec2(az * 5., 1.)) + .010 * noise(vec2(az * 19., 7.)); c = mix(mix(mist, vec3(.020, .020, .046), .25 + .5 * smoothstep(0., .03, h)), c, smoothstep(ridge - .0012, ridge + .0012, h)); }
  return c;
}
void main() {
  vec4 a = uInv * vec4(vQ, 1., 1.); vec3 d = normalize(a.xyz / a.w - uEye);
  if (d.y > -.0005) { o = vec4(dome(d, false), 1.); return; }
  // dark water around the island
  float t = (-5. - uEye.y) / d.y; vec3 p = uEye + d * t; float far = length(p.xz - uEye.xz);
  vec2 w = p.xz * .22; float n1 = noise(w + uTime * .25), n2 = noise(w * 2.7 - uTime * .33), n3 = noise(vec2(w.x * .35, w.y * 1.4) + uTime * .1);
  float calm = exp(-far * .004); vec3 N = normalize(vec3((n1 - .5) * .22 * calm, 1., (n2 - .5) * .34 * calm)); vec3 R = reflect(d, N); R.y = abs(R.y);
  float fr = .06 + .94 * pow(1. - max(dot(-d, N), 0.), 5.); vec3 c = vec3(.004, .009, .018) + dome(R, true) * fr;
  vec2 q = clamp(p.xz, uRect.xy + 3., uRect.zw - 3.); float e = length(p.xz - q); vec3 g = texture(uGlow, glowUv(q)).rgb;
  c += g * exp(-e * .075) * (.16 + .5 * smoothstep(.45, .8, n2) * n3); c += vec3(.02, .03, .05) * exp(-e * .1);
  if (d.z < 0.) { float s = (uBoard.z - p.z) / R.z; vec3 h = p + R * s; vec2 b = vec2(h.x / uBoard.x * .5 + .5, (h.y - uBoard.y) / uBoard.w); if (s > 0. && b.x > 0. && b.x < 1. && b.y > 0. && b.y < 1.) c += textureLod(uPix, vec2(b.x, 1. - b.y), 3.).rgb * fr * .5; }
  c = mix(c, mix(dusk(d), vec3(.020, .020, .046), .25), 1. - exp(-pow(far * .0007, 1.6)));
  o = vec4(c * (1. - .35 * uFocusK), 1.);
}`],

    // lightning, sparks, smoke, the beam over an open book
    fx: [head + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; layout(location=2) in vec3 aQ; uniform mat4 uView; uniform vec3 uRight, uUp; out vec4 vC; out vec2 vQ;
void main() { vQ = aQ.xy; vC = aC; gl_Position = uView * vec4(aP + (uRight * aQ.x + uUp * aQ.y) * aQ.z, 1.); }`,
    head + `in vec4 vC; in vec2 vQ; out vec4 o; void main() { float d = dot(vQ, vQ), k = exp(-d * 3.2) - .04; if (k <= 0.) discard; o = vec4(vC.rgb * k * max(vC.a, 0.), vC.a < 0. ? -vC.a * k : 0.); }`],

    down: [head + `out vec2 vUv; void main() { vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv * 2. - 1., 0., 1.); }`,
    head + `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform float uFirst;
void main() { vec2 s = uStep * .5; vec3 c = texture(uTex, vUv).rgb * 4. + texture(uTex, vUv - s * 2.).rgb + texture(uTex, vUv + s * 2.).rgb + texture(uTex, vUv + vec2(s.x, -s.y) * 2.).rgb + texture(uTex, vUv - vec2(s.x, -s.y) * 2.).rgb; c /= 8.;
  if (uFirst > .5) { c = min(c, vec3(9.)); float l = max(c.r, max(c.g, c.b)); c *= max(l - .5, 0.) / max(l, .001); } o = vec4(c, 1.); }`],
    up: [head + `out vec2 vUv; void main() { vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv * 2. - 1., 0., 1.); }`,
    head + `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform float uK;
void main() { vec2 s = uStep; vec3 c = texture(uTex, vUv).rgb * 4. + (texture(uTex, vUv + vec2(s.x, 0.)).rgb + texture(uTex, vUv - vec2(s.x, 0.)).rgb + texture(uTex, vUv + vec2(0., s.y)).rgb + texture(uTex, vUv - vec2(0., s.y)).rgb) * 2. + texture(uTex, vUv + s).rgb + texture(uTex, vUv - s).rgb + texture(uTex, vUv + vec2(s.x, -s.y)).rgb + texture(uTex, vUv - vec2(s.x, -s.y)).rgb; o = vec4(c / 16. * uK, 1.); }`],
    final: [head + `out vec2 vUv; void main() { vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv * 2. - 1., 0., 1.); }`,
    head + `in vec2 vUv; out vec4 o; uniform sampler2D uTex, uBloom; uniform float uTime, uDim;
vec3 film(vec3 x) { x *= 1.18; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() { vec3 c = texture(uTex, vUv).rgb + texture(uBloom, vUv).rgb * .62; vec2 q = vUv - .5; c *= 1. - dot(q, q) * .55; c *= uDim; c = film(c); c = pow(c, vec3(1. / 2.2));
  float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453); o = vec4(c + (n - .5) / 170., 1.); }`],
  };
})(typeof self !== 'undefined' ? self : globalThis);
