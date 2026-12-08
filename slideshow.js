// Daily Us — slideshow with soft, generated background music (no audio files).

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const SLIDE_PREFS_KEY = "daily-us-slideshow";
export const MUSIC_STYLES = [
  { id: "piano", label: "Soft piano" },
  { id: "dreamy", label: "Dreamy" },
  { id: "off", label: "Off" },
];

export function slidePrefs() {
  try { return { delay: 4, music: "piano", ...JSON.parse(localStorage.getItem(SLIDE_PREFS_KEY) || "{}") }; }
  catch { return { delay: 4, music: "piano" }; }
}
export function setSlidePrefs(p) {
  localStorage.setItem(SLIDE_PREFS_KEY, JSON.stringify({ ...slidePrefs(), ...p }));
}

// ---------- music ----------

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// Gentle progressions (MIDI notes). Each chord lasts one bar.
const SONGS = {
  piano: { bpm: 72, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]] },    // Cmaj7 Am7 Fmaj7 G7
  dreamy: { bpm: 60, chords: [[62, 65, 69, 72], [58, 62, 65, 69], [60, 64, 67, 70], [57, 60, 64, 67]] },   // Dm7 Bbmaj7 C7 Am7
};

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

export function createMusic(style) {
  const song = SONGS[style];
  if (!song) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ac = new AC(); // created during the tap, so phones allow sound

  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(ac.destination);
  const reverb = makeReverb(ac);
  const wet = ac.createGain(); wet.gain.value = style === "dreamy" ? 0.7 : 0.45;
  reverb.connect(wet).connect(master);
  const dry = ac.createGain(); dry.gain.value = 0.8;
  dry.connect(master);
  const bus = ac.createGain();
  bus.connect(dry); bus.connect(reverb);

  const beat = 60 / song.bpm;
  const bar = beat * 4;
  let next = ac.currentTime + 0.1;
  let barIndex = 0;
  let timer = null;

  function pianoNote(freq, t, vel, len) {
    // soft "felt piano": two detuned oscillators through a closing low-pass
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
    lp.connect(g).connect(bus);
  }

  function pad(freqs, t, len, vol) {
    const g = ac.createGain();
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 900; lp.Q.value = 0.3;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + len * 0.35);
    g.gain.linearRampToValueAtTime(vol * 0.8, t + len * 0.8);
    g.gain.linearRampToValueAtTime(0, t + len + 0.6);
    for (const f of freqs) for (const det of [-7, 7]) {
      const o = ac.createOscillator();
      o.type = "sawtooth"; o.frequency.value = f; o.detune.value = det;
      const og = ac.createGain(); og.gain.value = 0.12 / freqs.length;
      o.connect(og).connect(lp);
      o.start(t); o.stop(t + len + 0.7);
    }
    lp.connect(g).connect(bus);
  }

  function scheduleBar(t) {
    const chord = song.chords[barIndex % song.chords.length];
    const bass = midi(chord[0] - 24);
    if (style === "piano") {
      pianoNote(bass, t, 0.22, bar * 1.2);
      pad(chord.map(midi), t, bar, 0.05);
      // a slow, slightly varied arpeggio
      const pattern = barIndex % 2 ? [0, 2, 1, 3, 2, 1, 3, 2] : [0, 1, 2, 3, 2, 3, 1, 2];
      pattern.forEach((idx, i) => {
        if (Math.random() < 0.12 && i > 0) return; // breathe
        const up = idx === 3 && barIndex % 4 === 3 ? 12 : 0;
        pianoNote(midi(chord[idx] + 12 + up), t + i * beat / 2 + Math.random() * 0.02, 0.07 + Math.random() * 0.03, beat * 3);
      });
    } else {
      pad(chord.map(midi), t, bar, 0.14);
      pianoNote(bass, t, 0.12, bar * 1.4);
      // sparse twinkles
      for (let i = 0; i < 3; i++) {
        if (Math.random() < 0.45) continue;
        const n = chord[Math.floor(Math.random() * chord.length)] + 24;
        pianoNote(midi(n), t + (i * 4 + Math.floor(Math.random() * 3)) * beat / 3, 0.035, beat * 4);
      }
    }
    barIndex++;
  }

  function tick() {
    while (next < ac.currentTime + 1.5) { scheduleBar(next); next += bar; }
  }

  return {
    start() {
      ac.resume?.();
      next = Math.max(next, ac.currentTime + 0.1);
      tick();
      timer = setInterval(tick, 400);
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setValueAtTime(master.gain.value, ac.currentTime);
      master.gain.linearRampToValueAtTime(0.55, ac.currentTime + 2.5);
    },
    pause() {
      clearInterval(timer); timer = null;
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setValueAtTime(master.gain.value, ac.currentTime);
      master.gain.linearRampToValueAtTime(0, ac.currentTime + 0.6);
      setTimeout(() => { if (!timer) ac.suspend?.(); }, 700);
    },
    stop() {
      clearInterval(timer); timer = null;
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setValueAtTime(master.gain.value, ac.currentTime);
      master.gain.linearRampToValueAtTime(0, ac.currentTime + 1.2);
      setTimeout(() => ac.close?.(), 1400);
    },
  };
}

// ---------- slideshow ----------

/**
 * items: [{ path, caption, who, when }]
 * loadUrl(path) -> Promise<string object URL>
 */
export function startSlideshow({ items, loadUrl, title = "", delay, music }) {
  const prefs = slidePrefs();
  delay = (delay || prefs.delay) * 1000;
  music = music || prefs.music;
  const player = createMusic(music); // must run inside the tap

  const root = document.createElement("div");
  root.className = "slideshow";
  root.innerHTML = `
    <div class="ss-stage"><div class="ss-slide"></div><div class="ss-slide"></div></div>
    <div class="ss-progress"><i></i></div>
    <div class="ss-top">
      <button class="v-btn" data-ss="close" aria-label="Close">✕</button>
      <span class="ss-title">${esc(title)}</span>
      ${player ? `<button class="v-btn" data-ss="mute" aria-label="Sound">🔊</button>` : `<span class="v-spacer"></span>`}
    </div>
    <div class="ss-info"></div>
    <div class="ss-controls">
      <button class="v-btn" data-ss="prev" aria-label="Previous">⏮</button>
      <button class="v-btn big" data-ss="play" aria-label="Pause">⏸</button>
      <button class="v-btn" data-ss="next" aria-label="Next">⏭</button>
    </div>`;
  document.body.appendChild(root);
  document.body.classList.add("no-scroll");

  const slides = [...root.querySelectorAll(".ss-slide")];
  const info = root.querySelector(".ss-info");
  const bar = root.querySelector(".ss-progress i");
  const playBtn = root.querySelector('[data-ss="play"]');
  let index = -1, front = 0, playing = true, muted = false, timer = null, closed = false;
  let startedAt = 0, remaining = delay;

  const urls = new Map();
  const get = (i) => {
    const it = items[(i + items.length) % items.length];
    if (!urls.has(it.path)) urls.set(it.path, loadUrl(it.path).catch(() => null));
    return urls.get(it.path);
  };

  async function show(i) {
    index = (i + items.length) % items.length;
    const my = index;
    const url = await get(index);
    get(index + 1); // preload
    if (closed || my !== index) return;
    front = 1 - front;
    const el = slides[front];
    el.innerHTML = url ? `<img class="bg" src="${url}" alt=""><img class="fg" src="${url}" alt="">` : "";
    el.classList.remove("on", "zoom-a", "zoom-b");
    void el.offsetWidth; // restart animations
    el.style.setProperty("--dur", `${delay / 1000 + 1.5}s`);
    el.classList.add("on", index % 2 ? "zoom-a" : "zoom-b");
    slides[1 - front].classList.remove("on");
    const it = items[index];
    info.innerHTML = `<b>${esc(it.who)}</b> · ${esc(it.when)}${it.caption ? `<p>${esc(it.caption)}</p>` : ""}
      <span class="ss-count">${index + 1} / ${items.length}</span>`;
    if (playing) arm(delay);
  }

  function arm(ms) {
    clearTimeout(timer);
    remaining = ms;
    startedAt = performance.now();
    bar.style.transition = "none";
    bar.style.width = `${(1 - ms / delay) * 100}%`;
    void bar.offsetWidth;
    bar.style.transition = `width ${ms}ms linear`;
    bar.style.width = "100%";
    timer = setTimeout(() => show(index + 1), ms);
  }

  function setPlaying(on) {
    playing = on;
    playBtn.textContent = on ? "⏸" : "▶";
    playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
    root.classList.toggle("paused", !on);
    if (on) { arm(remaining); if (!muted) player?.start(); }
    else {
      clearTimeout(timer);
      remaining = Math.max(300, remaining - (performance.now() - startedAt));
      const w = getComputedStyle(bar).width;
      bar.style.transition = "none"; bar.style.width = w;
      player?.pause();
    }
  }

  function close() {
    closed = true;
    clearTimeout(timer);
    player?.stop();
    root.remove();
    document.body.classList.remove("no-scroll");
    document.removeEventListener("keydown", onKey);
  }

  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ss]");
    if (!b) { setPlaying(!playing); return; } // tap anywhere pauses / resumes
    const a = b.dataset.ss;
    if (a === "close") close();
    if (a === "play") setPlaying(!playing);
    if (a === "next") show(index + 1);
    if (a === "prev") show(index - 1);
    if (a === "mute") {
      muted = !muted;
      b.textContent = muted ? "🔇" : "🔊";
      if (muted) player.pause(); else if (playing) player.start();
    }
  });

  let sx = null;
  root.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
  root.addEventListener("touchend", (e) => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 50) { e.preventDefault(); show(index + (dx < 0 ? 1 : -1)); }
  });
  const onKey = (e) => {
    if (e.key === "Escape") close();
    if (e.key === "ArrowRight") show(index + 1);
    if (e.key === "ArrowLeft") show(index - 1);
    if (e.key === " ") { e.preventDefault(); setPlaying(!playing); }
  };
  document.addEventListener("keydown", onKey);

  player?.start();
  show(0);
  return { close };
}
