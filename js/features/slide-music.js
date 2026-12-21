// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — the slideshow's music and sounds, all generated live (no audio files).
// The slideshow itself is slideshow.js.


// ---------- music & sounds (all generated live, no audio files) ----------

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// Gentle progressions (MIDI notes). Each chord lasts one bar.
export const SONGS = {
  piano: { bpm: 72, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]] },   // Cmaj7 Am7 Fmaj7 G7
  dreamy: { bpm: 60, chords: [[62, 65, 69, 72], [58, 62, 65, 69], [60, 64, 67, 70], [57, 60, 64, 67]] },  // Dm7 Bbmaj7 C7 Am7
  calm: { bpm: 46, chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]] },    // Fmaj7 Em7 Dm7 Cmaj7
};
export const SOUNDSCAPES = new Set(["rain", "thunder", "nature"]);

function makeReverb(ac, seconds = 3) {
  const len = ac.sampleRate * seconds;
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.5;
  }
  const conv = ac.createConvolver();
  conv.buffer = buf;
  return conv;
}

function noiseBuffer(ac, color, seconds = 4) {
  const len = ac.sampleRate * seconds;
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (color === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (color === "pink") {
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11;
      } else d[i] = w;
    }
  }
  return buf;
}

/** One sound engine, made during a tap so phones allow sound. */
export function audioContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  return AC ? new AC() : null;
}

/** shared: an audioContext() to play on; it is left open when this music stops. */
export const isMusic = (style) => !!SONGS[style] || SOUNDSCAPES.has(style);

export function createMusic(style, shared = null) {
  if (!isMusic(style)) return null;
  const ac = shared || audioContext();
  if (!ac) return null;

  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(ac.destination);
  const reverb = makeReverb(ac, style === "nature" ? 1.5 : 3);
  const wet = ac.createGain(); wet.gain.value = style === "dreamy" || style === "calm" ? 0.7 : 0.45;
  reverb.connect(wet).connect(master);
  const dry = ac.createGain(); dry.gain.value = 0.8;
  dry.connect(master);
  const bus = ac.createGain();       // musical notes: dry + reverb
  bus.connect(dry); bus.connect(reverb);
  const sfx = ac.createGain();       // ambience: mostly dry
  sfx.connect(master);

  const level = SOUNDSCAPES.has(style) ? 0.8 : 0.55;
  let timer = null, ducked = false;
  const loops = []; // looping noise sources to stop later

  // ---------- instruments ----------
  function pianoNote(freq, t, vel, len, out = bus) {
    const g = ac.createGain();
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(4000, freq * 6), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(300, freq * 1.5), t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    for (const [type, det, amp] of [["triangle", 0, 1], ["sine", 4, 0.5]]) {
      const o = ac.createOscillator();
      const og = ac.createGain();
      o.type = type; o.frequency.value = freq; o.detune.value = det; og.gain.value = amp;
      o.connect(og).connect(lp);
      o.start(t); o.stop(t + len + 0.05);
    }
    lp.connect(g).connect(out);
  }

  function pad(freqs, t, len, vol, wave = "sawtooth", cutoff = 900) {
    const g = ac.createGain();
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = cutoff; lp.Q.value = 0.3;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + len * 0.35);
    g.gain.linearRampToValueAtTime(vol * 0.8, t + len * 0.8);
    g.gain.linearRampToValueAtTime(0, t + len + 0.6);
    for (const f of freqs) for (const det of [-7, 7]) {
      const o = ac.createOscillator();
      o.type = wave; o.frequency.value = f; o.detune.value = det;
      const og = ac.createGain(); og.gain.value = 0.12 / freqs.length;
      o.connect(og).connect(lp);
      o.start(t); o.stop(t + len + 0.7);
    }
    lp.connect(g).connect(bus);
  }

  function loopNoise(color, filters, vol) {
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac, color);
    src.loop = true;
    let node = src;
    for (const [type, freq, q = 0.7] of filters) {
      const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      node.connect(f); node = f;
    }
    const g = ac.createGain(); g.gain.value = vol;
    node.connect(g).connect(sfx);
    src.start();
    loops.push(src);
    return g;
  }

  // a single soft raindrop / drip
  const dropBuf = noiseBuffer(ac, "white", 0.05);
  function drop(t, vol) {
    const src = ac.createBufferSource(); src.buffer = dropBuf;
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1800 + Math.random() * 4000; bp.Q.value = 4;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (pan) { pan.pan.value = Math.random() * 2 - 1; src.connect(bp).connect(g).connect(pan).connect(sfx); }
    else src.connect(bp).connect(g).connect(sfx);
    src.start(t); src.stop(t + 0.05);
  }

  const brown = noiseBuffer(ac, "brown", 8);
  function thunder(t) {
    const src = ac.createBufferSource(); src.buffer = brown;
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 160 + Math.random() * 120;
    const g = ac.createGain();
    const peak = 0.6 + Math.random() * 0.5, rise = 0.2 + Math.random() * 1.2, fall = 4 + Math.random() * 5;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + rise);
    // a couple of rolling swells
    g.gain.linearRampToValueAtTime(peak * 0.45, t + rise + 0.8);
    g.gain.linearRampToValueAtTime(peak * 0.8, t + rise + 1.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + rise + fall);
    src.connect(lp).connect(g).connect(sfx);
    src.start(t, Math.random() * 3); src.stop(t + rise + fall + 0.1);
  }

  function bird(t) {
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    const out = ac.createGain(); out.gain.value = 0.06 + Math.random() * 0.05;
    if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; out.connect(pan); pan.connect(sfx); pan.connect(reverb); }
    else { out.connect(sfx); out.connect(reverb); }
    const base = 2200 + Math.random() * 2200;
    const n = 2 + Math.floor(Math.random() * 5);
    const kind = Math.random();
    for (let i = 0; i < n; i++) {
      const s = t + i * (0.11 + Math.random() * 0.08);
      const len = 0.05 + Math.random() * 0.07;
      const o = ac.createOscillator(); o.type = "sine";
      const f0 = base * (0.9 + Math.random() * 0.2);
      if (kind < 0.5) { o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f0 * 1.5, s + len); }
      else { o.frequency.setValueAtTime(f0 * 1.4, s); o.frequency.exponentialRampToValueAtTime(f0 * 0.8, s + len); }
      const g = ac.createGain();
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(1, s + 0.01); g.gain.exponentialRampToValueAtTime(0.001, s + len);
      o.connect(g).connect(out);
      o.start(s); o.stop(s + len + 0.02);
    }
  }

  // ---------- scheduling ----------
  let next = ac.currentTime + 0.1, barIndex = 0;
  let nextEvent = ac.currentTime + 0.1, nextBig = ac.currentTime + 4 + Math.random() * 6;

  function scheduleBar(t, song) {
    const beat = 60 / song.bpm, bar = beat * 4;
    const chord = song.chords[barIndex % song.chords.length];
    const bass = midi(chord[0] - 24);
    if (style === "piano") {
      pianoNote(bass, t, 0.22, bar * 1.2);
      pad(chord.map(midi), t, bar, 0.05);
      const pattern = barIndex % 2 ? [0, 2, 1, 3, 2, 1, 3, 2] : [0, 1, 2, 3, 2, 3, 1, 2];
      pattern.forEach((idx, i) => {
        if (Math.random() < 0.12 && i > 0) return; // breathe
        const up = idx === 3 && barIndex % 4 === 3 ? 12 : 0;
        pianoNote(midi(chord[idx] + 12 + up), t + i * beat / 2 + Math.random() * 0.02, 0.07 + Math.random() * 0.03, beat * 3);
      });
    } else if (style === "dreamy") {
      pad(chord.map(midi), t, bar, 0.14);
      pianoNote(bass, t, 0.12, bar * 1.4);
      for (let i = 0; i < 3; i++) {
        if (Math.random() < 0.45) continue;
        const n = chord[Math.floor(Math.random() * chord.length)] + 24;
        pianoNote(midi(n), t + (i * 4 + Math.floor(Math.random() * 3)) * beat / 3, 0.035, beat * 4);
      }
    } else { // calm: slow warm pad and an occasional soft bell
      pad(chord.map(midi), t, bar * 1.1, 0.16, "triangle", 700);
      pad([midi(chord[0] - 12)], t, bar * 1.1, 0.1, "sine", 400);
      if (Math.random() < 0.7) pianoNote(midi(chord[1 + Math.floor(Math.random() * 3)] + 12), t + beat * (1 + Math.floor(Math.random() * 2)), 0.05, bar);
    }
    barIndex++;
    return bar;
  }

  let ambience = null;
  function setupAmbience() {
    if (ambience) return;
    ambience = {};
    if (style === "rain" || style === "thunder") {
      const heavy = style === "thunder";
      ambience.hiss = loopNoise("pink", [["highpass", 500], ["lowpass", heavy ? 5000 : 7000]], heavy ? 0.35 : 0.22);
      ambience.body = loopNoise("brown", [["lowpass", heavy ? 900 : 600]], heavy ? 0.25 : 0.12);
    }
    if (style === "nature") {
      ambience.wind = loopNoise("brown", [["lowpass", 450]], 0.12);
      ambience.stream = loopNoise("pink", [["bandpass", 1400, 0.8]], 0.05);
      // slow gusts
      const lfo = ac.createOscillator(); lfo.frequency.value = 0.07;
      const depth = ac.createGain(); depth.gain.value = 0.07;
      lfo.connect(depth).connect(ambience.wind.gain); lfo.start();
      loops.push(lfo);
    }
  }

  function tick() {
    const horizon = ac.currentTime + 1.5;
    const song = SONGS[style];
    if (song) { while (next < horizon) next += scheduleBar(next, song); return; }
    setupAmbience();
    if (style === "rain" || style === "thunder") {
      while (nextEvent < horizon) { drop(nextEvent, 0.03 + Math.random() * 0.05); nextEvent += 0.03 + Math.random() * 0.09; }
      if (style === "thunder") while (nextBig < horizon) { thunder(nextBig); nextBig += 12 + Math.random() * 18; }
    }
    if (style === "nature") {
      while (nextEvent < horizon) { bird(nextEvent); nextEvent += 1.5 + Math.random() * 5; }
      while (nextBig < horizon) { // a little water drip now and then
        drop(nextBig, 0.05); nextBig += 2 + Math.random() * 6;
      }
    }
  }

  const fadeTo = (v, secs) => {
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setValueAtTime(master.gain.value, ac.currentTime);
    master.gain.linearRampToValueAtTime(v, ac.currentTime + secs);
  };

  return {
    start() {
      ac.resume?.();
      const now = ac.currentTime + 0.1;
      next = Math.max(next, now); nextEvent = Math.max(nextEvent, now);
      if (nextBig < now) nextBig = now + 3 + Math.random() * 6;
      tick();
      clearInterval(timer);
      timer = setInterval(tick, 400);
      fadeTo(ducked ? level * 0.2 : level, 2.5);
    },
    pause() {
      clearInterval(timer); timer = null;
      fadeTo(0, 0.6);
      if (!shared) setTimeout(() => { if (!timer) ac.suspend?.(); }, 700);
    },
    /** Turn down while a voice note plays. */
    duck(on) {
      ducked = on;
      if (timer) fadeTo(on ? level * 0.2 : level, on ? 0.4 : 1.5);
    },
    stop() {
      clearInterval(timer); timer = null;
      fadeTo(0, 1.2);
      setTimeout(() => { loops.forEach((l) => { try { l.stop(); } catch {} }); master.disconnect(); if (!shared) ac.close?.(); }, 1400); // already stopped
    },
  };
}

