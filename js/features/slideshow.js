// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — slideshow with soft, generated background music (no audio files).

import { overlayEffect } from "./effects.js";
import { icon } from "./look.js";
import { esc, html } from "./html.js";
import { audioContext, createMusic, isMusic } from "./slide-music.js";
import { logged } from "../app/errors.js";

export const SLIDE_PREFS_KEY = "daily-us-slideshow";
export const MUSIC_STYLES = [
  { id: "piano", label: "🎹 Soft piano" },
  { id: "dreamy", label: "✨ Dreamy" },
  { id: "calm", label: "🌙 Calm" },
  { id: "rain", label: "🌧️ Light rain" },
  { id: "thunder", label: "⛈️ Thunderstorm" },
  { id: "nature", label: "🌸 Nature" },
  { id: "off", label: "🔇 Off" },
];

export function slidePrefs() {
  try { return { delay: 4, music: "piano", ...JSON.parse(localStorage.getItem(SLIDE_PREFS_KEY) || "{}") }; }
  catch { return { delay: 4, music: "piano" }; }
}
export function setSlidePrefs(p) {
  localStorage.setItem(SLIDE_PREFS_KEY, JSON.stringify({ ...slidePrefs(), ...p }));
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
  const hasClipMusic = items.some((it) => it.video && it.music);
  const ac = (isMusic(music) || hasClipMusic) ? audioContext() : null; // must run inside the tap
  const player = ac ? createMusic(music, ac) : null;
  let clipMusic = null; // a clip's own background music, while it plays

  const root = document.createElement("div");
  root.className = "slideshow";
  root.innerHTML = html`
    <div class="ss-stage"><div class="ss-slide"></div><div class="ss-slide"></div></div>
    <div class="ss-progress"><i></i></div>
    <div class="ss-top">
      <button class="v-btn" data-ss="close" aria-label="Close">${icon("close", "✕")}</button>
      <span class="ss-title">${esc(title)}</span>
      ${player || hasClipMusic ? html`<button class="v-btn" data-ss="mute" aria-label="Sound">🔊</button>` : html`<span class="v-spacer"></span>`}
    </div>
    <div class="ss-info"></div>
    <div class="ss-controls">
      <button class="v-btn" data-ss="prev" aria-label="Previous">${icon("back", "⏮")}</button>
      <button class="v-btn big" data-ss="play" aria-label="Pause">${icon("pause", "⏸")}</button>
      <button class="v-btn" data-ss="next" aria-label="Next">${icon("chev", "⏭")}</button>
    </div>`;
  document.body.appendChild(root);
  document.body.classList.add("no-scroll");

  const slides = [...root.querySelectorAll(".ss-slide")];
  const info = root.querySelector(".ss-info");
  const bar = root.querySelector(".ss-progress i");
  const playBtn = root.querySelector('[data-ss="play"]');
  let index = -1, front = 0, playing = true, muted = false, timer = null, closed = false;
  let startedAt = 0, remaining = delay;

  const slideFx = [null, null]; // animated holiday effect on each slide
  const urls = new Map();
  const get = (i) => {
    const it = items[(i + items.length) % items.length];
    if (!urls.has(it.path)) urls.set(it.path, loadUrl(it.path).catch(logged("slideshow: load photo")));
    return urls.get(it.path);
  };

  // ----- voice notes: play them over the slide, with the music turned down -----
  let voice = null; // { audio, done }
  const audioUrls = new Map();
  function stopVoice() {
    if (!voice) return;
    voice.audio.pause();
    voice = null;
    endClipMusic();
    player?.duck(false);
    root.classList.remove("voice-on");
  }
  function endClipMusic() {
    if (!clipMusic) return;
    clipMusic.stop(); clipMusic = null;
    if (playing && !muted) player?.start();
  }
  async function playVoice(it, my, slideEl) {
    const path = it.video || it.audio;
    if (!audioUrls.has(path)) audioUrls.set(path, loadUrl(path).catch(logged("slideshow: load voice")));
    const url = await audioUrls.get(path);
    if (closed || my !== index) return;
    if (!url) { arm(delay); return; }
    let audio;
    if (it.video) {
      audio = document.createElement("video");
      audio.className = "fg"; audio.playsInline = true; audio.src = url;
      audio.muted = muted || it.sound === false;
      slideEl.querySelector("img.fg")?.replaceWith(audio);
      if (it.music && ac) {
        clipMusic = createMusic(it.music, ac);
        if (clipMusic) {
          player?.pause();
          if (it.sound !== false) clipMusic.duck(true);
          if (playing && !muted) clipMusic.start();
        }
      }
    } else audio = new Audio(url);
    voice = { audio, done: false };
    const v = voice;
    root.classList.add("voice-on");
    player?.duck(true);
    clearTimeout(timer);
    bar.style.transition = "none"; bar.style.width = "0%";
    audio.ontimeupdate = () => {
      if (audio.duration && isFinite(audio.duration)) bar.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
    };
    const finish = () => {
      if (voice !== v) return;
      v.done = true;
      endClipMusic();
      player?.duck(false);
      root.classList.remove("voice-on");
      bar.style.width = "100%";
      if (playing) { remaining = 1800; startedAt = performance.now(); timer = setTimeout(() => show(index + 1), 1800); }
    };
    audio.onended = finish;
    audio.onerror = finish;
    if (playing) audio.play().catch(finish);
  }

  async function show(i) {
    stopVoice();
    index = (i + items.length) % items.length;
    const my = index;
    const url = await get(index);
    get(index + 1); // preload
    if (closed || my !== index) return;
    front = 1 - front;
    const el = slides[front];
    slideFx[front]?.();
    el.innerHTML = url ? html`<img class="bg" src="${url}" alt=""><img class="fg" src="${url}" alt="">` : "";
    slideFx[front] = items[index].effect ? overlayEffect(el.querySelector("img.fg"), items[index].effect) : null;
    el.classList.remove("on", "zoom-a", "zoom-b");
    void el.offsetWidth; // restart animations
    el.style.setProperty("--dur", `${delay / 1000 + 1.5}s`);
    el.classList.add("on", index % 2 ? "zoom-a" : "zoom-b");
    slides[1 - front].classList.remove("on");
    const it = items[index];
    info.innerHTML = html`${it.video
      ? html`<span class="ss-voice">🎬 Clip</span>`
      : it.audio ? html`<span class="ss-voice">🎙️ Voice note</span>` : ""}<b>${esc(it.who)}</b> · ${esc(it.when)}${it.caption ? html`<p>${esc(it.caption)}</p>` : ""}
      <span class="ss-count">${index + 1} / ${items.length}</span>`;
    if (it.audio || it.video) playVoice(it, my, el);
    else if (playing) arm(delay);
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
    playBtn.innerHTML = on ? icon("pause", "⏸") : icon("play", "▶");
    playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
    root.classList.toggle("paused", !on);
    if (on) {
      if (!muted) (clipMusic || player)?.start();
      if (voice && !voice.done) { voice.audio.play().catch(() => {}); player?.duck(true); } // the phone blocked autoplay: it stays quiet
      else arm(remaining);
    } else {
      voice?.audio.pause();
      clearTimeout(timer);
      remaining = Math.max(300, remaining - (performance.now() - startedAt));
      const w = getComputedStyle(bar).width;
      bar.style.transition = "none"; bar.style.width = w;
      player?.pause();
      clipMusic?.pause();
    }
  }

  function close() {
    stopVoice();
    closed = true;
    clearTimeout(timer);
    player?.stop();
    slideFx.forEach((off) => off?.());
    if (ac) setTimeout(() => ac.close?.(), 1500);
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
      const m = clipMusic || player;
      if (muted) m?.pause(); else if (playing) m?.start();
      if (voice?.audio.tagName === "VIDEO") voice.audio.muted = muted || items[index]?.sound === false;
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
