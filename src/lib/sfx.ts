/**
 * The app's sound effects, synthesized with Web Audio (no audio files).
 * Style: modern motion-design UI — short soft clicks and ticks, a rising swish into a deep
 * sub-bass impact for reveals, a bright chime for wins and a falling bass drop for losses.
 * Works with an AudioContext (live) or an OfflineAudioContext (rendering previews).
 */
export type SfxType = 'click' | 'reveal' | 'win' | 'lose' | 'tick' | 'alarm' | 'intro' | 'welcome' | 'ready';

type Ctx = BaseAudioContext;

let noiseCache: { ctx: Ctx; buf: AudioBuffer } | null = null;
const noise = (ctx: Ctx) => {
  if (noiseCache?.ctx === ctx) return noiseCache.buf;
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseCache = { ctx, buf };
  return buf;
};

/** Gain node with a fast attack and exponential decay. */
const env = (ctx: Ctx, out: AudioNode, t: number, peak: number, attack: number, decay: number) => {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
};

/** A tone whose pitch glides from f0 to f1. */
const tone = (ctx: Ctx, out: AudioNode, t: number, o: { f0: number; f1?: number; glide?: number; type?: OscillatorType; peak: number; attack?: number; decay: number }) => {
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f0, t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.glide ?? o.decay));
  osc.connect(env(ctx, out, t, o.peak, o.attack ?? 0.004, o.decay));
  osc.start(t);
  osc.stop(t + (o.attack ?? 0.004) + o.decay + 0.05);
};

/** Filtered noise: a click, a tick, or (with a moving filter) a swish. */
const hiss = (ctx: Ctx, out: AudioNode, t: number, o: { type: BiquadFilterType; f0: number; f1?: number; q?: number; peak: number; attack?: number; decay: number }) => {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = o.type;
  f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.f0, t);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + (o.attack ?? 0.004) + o.decay);
  src.connect(f);
  f.connect(env(ctx, out, t, o.peak, o.attack ?? 0.002, o.decay));
  src.start(t, Math.random() * 0.5);
  src.stop(t + (o.attack ?? 0.002) + o.decay + 0.05);
};

/** Deep sub-bass hit, like a trailer/motion-design impact. */
const impact = (ctx: Ctx, out: AudioNode, t: number, peak = 0.9) => {
  tone(ctx, out, t, { f0: 140, f1: 42, glide: 0.35, peak, attack: 0.003, decay: 0.7 });
  hiss(ctx, out, t, { type: 'lowpass', f0: 2500, f1: 200, peak: peak * 0.35, decay: 0.18 });
};

/** Bright two-layer chime note. */
const chime = (ctx: Ctx, out: AudioNode, t: number, f: number, peak: number, decay = 0.55) => {
  tone(ctx, out, t, { f0: f, peak, decay });
  tone(ctx, out, t, { f0: f * 2, type: 'triangle', peak: peak * 0.25, decay: decay * 0.6 });
};

export function playSfx(ctx: Ctx, type: SfxType, t = ctx.currentTime) {
  const out = ctx.createGain();
  out.gain.value = 0.8;
  out.connect(ctx.destination);

  switch (type) {
    case 'click': // soft UI click: tiny noise snap + a short high blip
      hiss(ctx, out, t, { type: 'bandpass', f0: 4500, q: 1.2, peak: 0.35, decay: 0.025 });
      tone(ctx, out, t, { f0: 1900, f1: 1300, peak: 0.12, decay: 0.035 });
      break;
    case 'tick': // wheel tick
      hiss(ctx, out, t, { type: 'highpass', f0: 3200, peak: 0.3, decay: 0.012 });
      tone(ctx, out, t, { f0: 2600, peak: 0.08, decay: 0.015 });
      break;
    case 'ready': // pop: quick upward pitch blip with a click on top
      tone(ctx, out, t, { f0: 320, f1: 980, glide: 0.06, peak: 0.45, decay: 0.09 });
      hiss(ctx, out, t, { type: 'bandpass', f0: 3500, q: 1.5, peak: 0.2, decay: 0.02 });
      break;
    case 'reveal': // rising swish into a deep impact
      hiss(ctx, out, t, { type: 'bandpass', f0: 350, f1: 5000, q: 2, peak: 0.35, attack: 0.28, decay: 0.08 });
      impact(ctx, out, t + 0.34);
      chime(ctx, out, t + 0.34, 1318.5, 0.12, 0.6);
      break;
    case 'win': // sparkly rising arpeggio with a soft sub underneath
      [659.3, 830.6, 987.8, 1318.5].forEach((f, i) => chime(ctx, out, t + i * 0.075, f, 0.22, 0.5 + i * 0.12));
      tone(ctx, out, t, { f0: 110, f1: 55, glide: 0.3, peak: 0.4, decay: 0.5 });
      hiss(ctx, out, t + 0.22, { type: 'highpass', f0: 7000, peak: 0.08, attack: 0.05, decay: 0.6 });
      break;
    case 'lose': // falling bass drop with a muted thud
      tone(ctx, out, t, { f0: 220, f1: 50, glide: 0.6, type: 'triangle', peak: 0.5, decay: 0.75 });
      tone(ctx, out, t, { f0: 330, f1: 110, glide: 0.45, peak: 0.15, decay: 0.45 });
      hiss(ctx, out, t, { type: 'lowpass', f0: 900, f1: 150, peak: 0.25, decay: 0.2 });
      break;
    case 'alarm': // urgent two-tone pulses
      [0, 0.18, 0.36].forEach((d, i) => {
        tone(ctx, out, t + d, { f0: i % 2 ? 880 : 1175, type: 'square', peak: 0.09, decay: 0.12 });
        tone(ctx, out, t + d, { f0: i % 2 ? 880 : 1175, peak: 0.2, decay: 0.12 });
      });
      break;
    case 'intro': // mysterious: low swell, rising swish, impact, then a high chime
      tone(ctx, out, t, { f0: 55, f1: 82, glide: 0.6, peak: 0.35, attack: 0.4, decay: 0.3 });
      hiss(ctx, out, t + 0.1, { type: 'bandpass', f0: 250, f1: 4000, q: 2, peak: 0.25, attack: 0.5, decay: 0.1 });
      impact(ctx, out, t + 0.65, 0.75);
      chime(ctx, out, t + 0.68, 987.8, 0.14, 0.9);
      chime(ctx, out, t + 0.8, 1480, 0.08, 0.8);
      break;
    case 'welcome': // pop + friendly two-note chime
      tone(ctx, out, t, { f0: 300, f1: 900, glide: 0.06, peak: 0.35, decay: 0.08 });
      chime(ctx, out, t + 0.07, 1046.5, 0.2, 0.4);
      chime(ctx, out, t + 0.17, 1568, 0.18, 0.6);
      break;
  }
}
