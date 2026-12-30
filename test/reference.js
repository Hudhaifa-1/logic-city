// A plain, ordinary version of the same computer, written without any gates.
// The tests run both side by side: if one gate in the city were wrong, they would disagree.
module.exports = function reference(program, data, seed) {
  const rom = new Uint16Array(512); rom.set(program);
  const ram = new Uint8Array(256); if (data) ram.set(data);
  const s = { pc: 0, link: 0, r: new Uint8Array(8), C: 0, Z: 0, N: 0, x: 0, y: 0, horn: 0, bell: 0, count: 0, dice: seed & 0xffff, screen: new Uint8Array(1024), ram, rom, keyIn: 0, keys: 0, cycles: 0 };
  const mix = [3, 9, 6, 14, 1, 11, 4, 12];
  s.step = () => {
    const w = rom[s.pc], op = w >> 12, rd = (w >> 9) & 7, rs = (w >> 6) & 7, rt = (w >> 3) & 7, fn = w & 7, imm = w & 255, r = s.r;
    let next = (s.pc + 1) & 511, res = -1, clear = 0, link = -1;
    const sum = (a, b, c) => { const v = a + b + c; s.C = v >> 8; return v & 255; };
    const flags = (v) => { s.Z = +(v === 0); s.N = v >> 7; return v; };
    switch (op) {
      case 1: {
        const a = r[rs], b = r[rt];
        res = flags(fn === 0 ? sum(a, b, 0) : fn === 1 ? sum(a, b ^ 255, 1) : fn === 2 ? sum(a, b, s.C) : fn === 3 ? sum(a, b ^ 255, s.C) : fn === 4 ? a & b : fn === 5 ? a | b : fn === 6 ? a ^ b : a >> 1);
        if (fn === 7) s.C = a & 1;
        break;
      }
      case 2: res = imm; break;
      case 3: res = flags(sum(r[rd], imm, 0)); break;
      case 4: flags(sum(r[rd], imm ^ 255, 1)); break;
      case 5: flags(sum(r[rs], r[rt] ^ 255, 1)); break;
      case 6: res = flags(r[rd] & imm); break;
      case 7: { const p = r[rs] * r[rt]; res = fn & 1 ? p >> 8 : p & 255; break; }
      case 8: res = ram[r[rs]]; break;
      case 9: ram[r[rs]] = r[rd]; break;
      case 10: res = ram[imm]; break;
      case 11: ram[imm] = r[rd]; break;
      case 12: {
        const d = mix.reduce((v, k, b) => v | (((s.dice >> k) & 1) << b), 0);
        res = [s.keys, d, s.screen[s.y * 32 + s.x], s.bell][w & 3]; break;
      }
      case 13: { const v = r[rd]; if (fn === 0) s.x = v & 31; else if (fn === 1) s.y = v & 31; else if (fn === 2) s.screen[s.y * 32 + s.x] = v & 7; else if (fn === 3) clear = 1; else if (fn === 4) s.horn = v; break; }
      case 14: if (([1, s.Z, s.C, s.N][rd >> 1]) ^ (rd & 1)) next = w & 511; break;
      case 15: if (rd & 1) next = s.link; else { link = next; next = w & 511; } break;
    }
    if (res >= 0) r[rd] = res;
    if (link >= 0) s.link = link;
    s.bell = +(s.count === 1023) | (s.bell & (clear ^ 1));
    s.count = (s.count + 1) & 1023;
    s.dice = ((s.dice << 1) & 0xffff) | (1 ^ (((s.dice >> 15) ^ (s.dice >> 13) ^ (s.dice >> 12) ^ (s.dice >> 10)) & 1));
    s.keys = s.keyIn; s.pc = next; s.cycles++;
  };
  return s;
};
