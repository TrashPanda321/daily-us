// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — record a short voice note to go with a photo.
import { icon } from "./look.js";
import { html } from "./html.js";

export const MAX_SECONDS = 60;

const TYPES = [
  ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "m4a"], // plays on iPhone and Android
  ["audio/mp4", "audio/mp4", "m4a"],
  ["audio/webm;codecs=opus", "audio/webm", "webm"],
  ["audio/webm", "audio/webm", "webm"],
  ["audio/ogg;codecs=opus", "audio/ogg", "ogg"],
];

export function canRecord() {
  return !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
}

function pickType() {
  for (const [mime, type, ext] of TYPES) if (MediaRecorder.isTypeSupported?.(mime)) return { mime, type, ext };
  return { mime: "", type: "audio/mp4", ext: "m4a" };
}

export const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * Opens the recorder. Resolves to { blob, type, ext, seconds } when saved,
 * "remove" if an existing note was removed, or null if cancelled.
 */
export function openRecorder(existing = null) {
  return new Promise((resolve) => {
    let stream = null, rec = null, chunks = [], startedAt = 0, tick = null, raf = 0;
    let result = existing; // { blob, type, ext, seconds }
    let audio = null, analyser = null, ac = null;
    let dirty = false; // something changed that Save would keep

    const root = document.createElement("div");
    root.className = "recorder";
    root.innerHTML = html`
      <div class="rec-card">
        <div class="rec-head"><button class="link" data-rec="cancel">Cancel</button><b>Voice note</b><button
            class="link strong" data-rec="save" disabled>Save</button></div>
        <canvas class="rec-wave" width="600" height="120"></canvas>
        <div class="rec-time">0:00</div>
        <p class="rec-msg muted">Tap the button and say something sweet. Up to ${MAX_SECONDS} seconds.</p>
        <div class="rec-buttons">
          <button class="rec-side" data-rec="play" hidden>${icon("play", "▶")}</button>
          <button class="rec-main" data-rec="toggle" aria-label="Record"><span></span></button>
          <button class="rec-side" data-rec="remove" hidden>🗑</button>
        </div>
      </div>`;
    document.body.appendChild(root);
    const $ = (s) => root.querySelector(s);
    const wave = $(".rec-wave"), wctx = wave.getContext("2d");
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#f4577e";

    function ui(mode) {
      root.dataset.mode = mode; // idle | recording | recorded
      $(".rec-main").setAttribute("aria-label", mode === "recording" ? "Stop" : mode === "recorded" ? "Record again" : "Record");
      $('[data-rec="play"]').hidden = mode !== "recorded";
      $('[data-rec="remove"]').hidden = mode !== "recorded";
      $('[data-rec="save"]').disabled = mode === "recording" || !dirty;
      if (mode === "recorded") {
        $(".rec-time").textContent = fmt(result.seconds || 0);
        $(".rec-msg").textContent = "Play it back, record again, or tap Save.";
      }
      if (mode === "idle") {
        $(".rec-time").textContent = "0:00";
        $(".rec-msg").textContent = existing && result === null
          ? "Voice note removed. Tap Save to keep it that way, or record a new one."
          : `Tap the button and say something sweet. Up to ${MAX_SECONDS} seconds.`;
      }
      drawIdle();
    }

    function drawIdle() {
      wctx.clearRect(0, 0, wave.width, wave.height);
      wctx.fillStyle = "rgba(127,127,127,.35)";
      for (let i = 0; i < 60; i++) wctx.fillRect(i * 10 + 3, 57, 4, 6);
    }

    const levels = [];
    function drawLive() {
      if (!analyser) return;
      const data = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v - 128) / 128);
      levels.push(peak); if (levels.length > 60) levels.shift();
      wctx.clearRect(0, 0, wave.width, wave.height);
      wctx.fillStyle = accent;
      levels.forEach((l, i) => {
        const h = Math.max(6, Math.min(110, l * 260));
        wctx.fillRect(i * 10 + 3 + (60 - levels.length) * 10, 60 - h / 2, 4, h);
      });
      raf = requestAnimationFrame(drawLive);
    }

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch {
        $(".rec-msg").textContent = "Daily Us needs microphone access. Allow it in your phone's settings for this app, then try again.";
        return;
      }
      const t = pickType();
      rec = new MediaRecorder(stream, t.mime ? { mimeType: t.mime, audioBitsPerSecond: 64000 } : undefined);
      chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        const seconds = (performance.now() - startedAt) / 1000;
        const type = (rec.mimeType || t.type).split(";")[0] || t.type;
        const ext = type.includes("webm") ? "webm" : type.includes("ogg") ? "ogg" : "m4a";
        result = { blob: new Blob(chunks, { type }), type, ext, seconds: Math.min(seconds, MAX_SECONDS) };
        dirty = true;
        cleanupStream();
        ui("recorded");
      };
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        analyser = ac.createAnalyser(); analyser.fftSize = 512;
        ac.createMediaStreamSource(stream).connect(analyser);
      } catch {} // no sound meter on this phone: it records anyway
      levels.length = 0;
      rec.start(250);
      startedAt = performance.now();
      ui("recording");
      $(".rec-msg").textContent = "Recording… tap again to stop.";
      tick = setInterval(() => {
        const s = (performance.now() - startedAt) / 1000;
        $(".rec-time").textContent = fmt(s);
        if (s >= MAX_SECONDS) stop();
      }, 200);
      drawLive();
    }

    function stop() {
      clearInterval(tick); tick = null;
      cancelAnimationFrame(raf);
      if (rec && rec.state !== "inactive") rec.stop();
    }

    function cleanupStream() {
      stream?.getTracks().forEach((t) => t.stop()); stream = null;
      ac?.close?.(); ac = null; analyser = null;
    }

    function stopPlayback() {
      if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); audio = null; }
      $('[data-rec="play"]').innerHTML = icon("play", "▶");
    }

    function close(value) {
      stop(); cleanupStream(); stopPlayback();
      root.remove();
      resolve(value);
    }

    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-rec]");
      if (!b) return;
      const a = b.dataset.rec;
      if (a === "cancel") close(null);
      if (a === "toggle") {
        stopPlayback();
        if (root.dataset.mode === "recording") stop(); else start();
      }
      if (a === "play") {
        if (audio) { stopPlayback(); return; }
        audio = new Audio(URL.createObjectURL(result.blob));
        audio.onended = stopPlayback;
        audio.play().catch(() => stopPlayback());
        b.innerHTML = icon("pause", "⏸");
      }
      if (a === "remove") { stopPlayback(); result = null; dirty = !!existing; ui("idle"); }
      if (a === "save") {
        if (result) close(result);
        else close(existing ? "remove" : null);
      }
    });

    ui(existing ? "recorded" : "idle");
  });
}
