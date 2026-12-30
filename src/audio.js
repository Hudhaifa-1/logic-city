// Sound: the horn of the city, the heart when time is slow, thunder, and a quiet night around it.
(function (root) {
  class Sound {
    constructor() { this.on = true; this.last = 0; this.ticks = 0; }
    start() {
      if (this.ctx) { this.ctx.resume(); return; }
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      const c = this.ctx = new A(), m = this.master = c.createGain(); m.gain.value = this.on ? 0.55 : 0;
      const press = c.createDynamicsCompressor(); m.connect(press); press.connect(c.destination);
      // the horn: one tone at a time, chosen by eight lights
      this.hornO = c.createOscillator(); this.hornO.type = 'square'; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; this.hornG = c.createGain(); this.hornG.gain.value = 0;
      this.hornO.connect(f); f.connect(this.hornG); this.hornG.connect(m); this.hornO.start();
      // the night: two soft tones that drift
      const pad = this.pad = c.createGain(); pad.gain.value = 0; const pf = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 340; pad.connect(pf); pf.connect(m);
      for (const [hz, g] of [[55, 0.5], [82.6, 0.32], [110.4, 0.2], [164.9, 0.08]]) { const o = c.createOscillator(), k = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'triangle'; o.frequency.value = hz; k.gain.value = g; l.frequency.value = 0.03 + Math.random() * 0.06; lg.gain.value = g * 0.6; l.connect(lg); lg.connect(k.gain); o.connect(k); k.connect(pad); o.start(); l.start(); }
      pad.gain.linearRampToValueAtTime(0.12, c.currentTime + 6);
      const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    mute(v) { this.on = !v; if (this.ctx) this.master.gain.setTargetAtTime(v ? 0 : 0.55, this.ctx.currentTime, 0.05); }
    horn(v) { if (!this.ctx || v === this.last) return; this.last = v; const t = this.ctx.currentTime; if (v) { this.hornO.frequency.setTargetAtTime(110 * 2 ** (v / 12), t, 0.004); this.hornG.gain.setTargetAtTime(0.085, t, 0.006); } else this.hornG.gain.setTargetAtTime(0, t, 0.05); }
    note(hz, g, len, type = 'sine', to) { if (!this.ctx || !this.on) return; const c = this.ctx, o = c.createOscillator(), k = c.createGain(), t = c.currentTime; o.type = type; o.frequency.setValueAtTime(hz, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(g, t + 0.006); k.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(k); k.connect(this.master); o.start(t); o.stop(t + len + 0.02); }
    beat(soft = 1) { this.note(74, 0.5 * soft, 0.3, 'sine', 38); }
    right() { [0, 4, 7, 12].forEach((k, i) => setTimeout(() => this.note(440 * 2 ** (k / 12), 0.11, 0.7, 'triangle'), i * 90)); }
    wrong() { this.note(150, 0.22, 0.3, 'triangle', 92); }
    // small bells for the signals of one moment. More signals, more bells
    moment(changed) { if (!changed) return; const scale = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22], k = Math.min(3, 1 + (changed >> 4)); for (let i = 0; i < k; i++) this.note(330 * 2 ** (scale[(this.ticks * 3 + i * 4 + changed) % 10] / 12), 0.022, 0.32, 'triangle'); this.ticks++; }
    thunder() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(90, t + 1.5); g.gain.setValueAtTime(0.75, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.9); s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 2); this.note(58, 0.6, 1.2, 'sine', 26); }
  }
  root.TC.Sound = Sound;
})(typeof self !== 'undefined' ? self : globalThis);
