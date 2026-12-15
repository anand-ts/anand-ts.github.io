"use strict";
const $ = (selector) => document.querySelector(selector);
const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const theme = $("#theme");
theme.hidden = false;
theme.onclick = () => {
  theme.setAttribute("aria-pressed", String(root.classList.toggle("dark")));
  tint();
  renderType();
};

// Draw the original SVG contours once, a few lines at a time. The canvas retains finished strokes.
const portrait = $(".portrait canvas");
const pencil = portrait.getContext("2d");
const redraw = $("#redraw");
const traces = portraitLines.map((points) => {
  const path = new Path2D();
  path.moveTo(points[0], points[1]);
  let length = 0,
    top = points[1];
  for (let i = 2; i < points.length; i += 2) {
    path.lineTo(points[i], points[i + 1]);
    length += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
    top = Math.min(top, points[i + 1]);
  }
  return {
    path,
    length,
    start: (0.65 * top) / 10050,
    duration: 0.04 + 0.3 * Math.min(length / 15000, 1),
  };
});
let portraitFrame;
pencil.setTransform(0.16, 0, 0, 0.16, 12, 16);
pencil.strokeStyle = "#171816";
pencil.lineWidth = 11;
pencil.lineCap = "round";
pencil.lineJoin = "round";
function drawPortrait(animate) {
  cancelAnimationFrame(portraitFrame);
  const start = performance.now();
  pencil.clearRect(-75, -100, 4764, 10251);
  const pending = traces.slice();
  redraw.hidden = false;
  redraw.textContent = animate ? "skip drawing ↓" : "↻ draw again";
  function tick(t) {
    const progress = animate ? (t - start) / 3800 : 2;
    pencil.setLineDash([]);
    for (let i = pending.length - 1; i >= 0; i--) {
      const line = pending[i];
      if (progress < line.start + line.duration) continue;
      pencil.stroke(line.path);
      pending.splice(i, 1);
    }
    // Repaint only the currently growing tips on a separate transparent layer.
    if (pending.length) {
      const tips = portraitTips.getContext("2d");
      tips.clearRect(-75, -100, 4764, 10251);
      for (const { path, length, start, duration } of pending) {
        if (progress <= start) continue;
        tips.setLineDash([(length * (progress - start)) / duration, length + 1]);
        tips.stroke(path);
      }
      portraitFrame = requestAnimationFrame(tick);
    } else {
      portraitTips.hidden = true;
      portraitFrame = 0;
      redraw.textContent = "↻ draw again";
    }
  }
  portraitTips.hidden = !animate;
  tick(start);
}
const portraitTips = portrait.cloneNode(false);
portraitTips.removeAttribute("aria-label");
portraitTips.setAttribute("aria-hidden", "true");
portrait.after(portraitTips);
const tips = portraitTips.getContext("2d");
tips.setTransform(pencil.getTransform());
tips.strokeStyle = pencil.strokeStyle;
tips.lineWidth = pencil.lineWidth;
tips.lineCap = "round";
tips.lineJoin = "round";
redraw.onclick = () => drawPortrait(!portraitFrame);
drawPortrait(!reduced.matches);
window.addEventListener("beforeprint", () => drawPortrait(false));

// Cache geometry and rasterize each unique letter just once per color change.
const art = $(".type-art canvas"),
  ink = art.getContext("2d"),
  pause = $("#pause");
const { sin, cos, PI } = Math;
let turn = 0.15,
  tilt = 0.45,
  playing = !reduced.matches,
  explicitlyPaused = false,
  visible = false,
  drag;
const letters = [],
  sprites = new Map();
function bandPoint(u, v) {
  const r = 170 + 16 * cos(3 * u) + v * 40 * sin(2 * u + 0.6);
  return { x: r * cos(u), y: 48 * sin(2 * u + 0.7) + v * 68, z: r * sin(u), px: 0, py: 0 };
}
const nameBand = "ANAND TSOGTJARGAL · ".repeat(4);
const step = (2 * PI) / nameBand.length;
for (let row = 0; row < 9; row++) {
  for (let j = 0; j < nameBand.length; j++) {
    const glyph = nameBand[j];
    if (glyph === " ") continue;
    const u = -(j + 0.43 * row) * step,
      v = row / 4 - 1;
    letters.push({
      glyph,
      p: bandPoint(u, v),
      a: bandPoint(u - step * 0.86, v),
      b: bandPoint(u, v + 0.215),
      alpha: 0,
    });
    sprites.set(glyph, null);
  }
}
function tint() {
  const color = getComputedStyle(root).getPropertyValue("--accent").trim();
  for (const letter of sprites.keys()) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 88;
    const ctx = c.getContext("2d");
    ctx.fillStyle = color;
    ctx.font = "900 76px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letter, 32, 44, 56);
    sprites.set(letter, c);
  }
}
tint();
function renderType() {
  const ct = cos(turn),
    st = sin(turn),
    cx = cos(tilt),
    sx = sin(tilt);
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  function project(pt) {
    const x = pt.x * ct - pt.z * st,
      z = pt.x * st + pt.z * ct;
    const h = pt.y * cx - z * sx,
      depth = pt.y * sx + z * cx,
      f = 900 / (900 - depth);
    pt.px = f * (0.96 * x + 0.28 * h) * 1.25;
    pt.py = f * (0.96 * h - 0.28 * x) * 1.09;
    return depth;
  }
  for (const l of letters) {
    l.alpha = Math.max(0.19, Math.min(1, 0.67 + project(l.p) / 330));
    project(l.a);
    project(l.b);
    left = Math.min(left, l.p.px);
    right = Math.max(right, l.p.px);
    top = Math.min(top, l.p.py);
    bottom = Math.max(bottom, l.p.py);
  }
  const scale = Math.min((art.width * 0.91) / (right - left), (art.height * 0.87) / (bottom - top));
  const ox = (art.width - (left + right) * scale) / 2,
    oy = (art.height - (top + bottom) * scale) / 2;
  ink.resetTransform();
  ink.clearRect(0, 0, art.width, art.height);
  for (const { p, a, b, glyph, alpha } of letters) {
    ink.setTransform(
      ((a.px - p.px) * scale) / 60,
      ((a.py - p.py) * scale) / 60,
      ((b.px - p.px) * scale) / 56,
      ((b.py - p.py) * scale) / 56,
      ox + p.px * scale,
      oy + p.py * scale,
    );
    ink.globalAlpha = alpha;
    ink.drawImage(sprites.get(glyph), -32, -44);
  }
}
let prev = 0,
  animation;
function animate(t) {
  if (!playing || !visible || document.hidden || drag) return;
  if (t - prev >= 32) {
    turn += Math.min(t - prev, 60) * 0.00022;
    renderType();
    prev = t;
  }
  animation = requestAnimationFrame(animate);
}
function playback() {
  cancelAnimationFrame(animation);
  pause.textContent = playing ? "pause Ⅱ" : "play ▷";
  if (playing && visible && !document.hidden && !drag) animation = requestAnimationFrame(animate);
}
pause.onclick = () => {
  playing = !playing;
  explicitlyPaused = !playing;
  playback();
};
reduced.addEventListener("change", () => {
  if (reduced.matches && portraitFrame) drawPortrait(false);
  playing = !reduced.matches && !explicitlyPaused;
  playback();
});
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  playback();
}).observe(art);
document.addEventListener("visibilitychange", playback);
new ResizeObserver(() => {
  const width = Math.min(1160, Math.round(art.clientWidth * Math.min(devicePixelRatio, 2)));
  if (!width || width === art.width) return;
  art.width = width;
  art.height = Math.round((width * 430) / 580);
  renderType();
}).observe(art);
art.onpointerdown = (e) => {
  drag = [e.clientX, e.clientY, turn, tilt];
  art.setPointerCapture(e.pointerId);
  playback();
};
art.onlostpointercapture = () => {
  drag = null;
  playback();
};
art.onpointermove = (e) => {
  if (!drag) return;
  turn = drag[2] - (e.clientX - drag[0]) * 0.012;
  tilt = Math.max(-1, Math.min(1, drag[3] + (e.clientY - drag[1]) * 0.006));
  renderType();
};
art.onkeydown = (e) => {
  if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  e.preventDefault();
  turn += e.key === "ArrowLeft" ? 0.18 : -0.18;
  renderType();
};
renderType();
playback();

const hour = $("#hour");
hour.hidden = false;
hour.oninput = () => {
  const i = Number(hour.value);
  const h = [6, 9, 13, 16, 19, 23, 2, 5][i];
  const period = ["dawn", "morning", "midday", "afternoon", "dusk", "night", "night", "dawn"][i];
  $("#unuudur").src = "media/unuudur-" + h + ".png";
  $("#unuudur").alt = "unuudur.bid at " + period + " in Mongolian";
  $("#time").textContent = String(h).padStart(2, "0") + ":00";
  $("#day").textContent = [
    "friday · dawn",
    "friday · morning",
    "friday · midday",
    "friday · afternoon",
    "friday · dusk",
    "friday night",
    "saturday · friday night",
    "saturday · night ended",
  ][i];
  hour.setAttribute("aria-valuetext", $("#time").textContent + " " + $("#day").textContent);
};
hour.oninput();

// Browser study of Bansh's Latin input forms. The native editor also handles mixed-script edits.
const pairs = {
  a: "а",
  ai: "ай",
  b: "б",
  c: "ц",
  ch: "ч",
  d: "д",
  e: "э",
  ei: "эй",
  f: "ф",
  g: "г",
  h: "х",
  i: "и",
  ii: "ий",
  iii: "ы",
  j: "ж",
  k: "к",
  kh: "х",
  l: "л",
  m: "м",
  n: "н",
  p: "п",
  q: "ө",
  qi: "өй",
  r: "р",
  s: "с",
  sh: "ш",
  sxc: "щ",
  t: "т",
  v: "в",
  w: "ү",
  wi: "үй",
  x: "х",
  y: "ы",
  ya: "я",
  ye: "е",
  yo: "ё",
  yu: "ю",
  z: "з",
  "'": "ь",
  "''": "Ь",
  '"': "ъ",
  '""': "Ъ",
};
function transliterate(raw) {
  let out = "",
    front = false;
  const pattern = /["'][ou]i?|[ou]["']i?|[ou]i?|sxc|iii|ii|ai|ei|ch|kh|sh|qi|wi|y[aeou]|''|""|./giu;
  for (const part of raw.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').match(pattern) || []) {
    const key = part.toLowerCase();
    let letter = pairs[key];
    if (/^[aeqw]|^y[aeou]/.test(key)) front = /^[eqw]|^ye/.test(key);
    if (/^["']?[ou]/.test(key)) {
      if (/["']/.test(key)) front = key.includes("'");
      letter =
        (key.includes("u") ? (front ? "ү" : "у") : front ? "ө" : "о") +
        (key.endsWith("i") ? "й" : "");
    }
    if (!letter) {
      out += part;
      front = false;
      continue;
    }
    if (/[A-Z]/.test(part[0])) letter = letter[0].toUpperCase() + letter.slice(1);
    if (letter.length > 1 && /I$/.test(part)) letter = letter[0] + "Й";
    out += letter;
  }
  return out;
}
const keys = $("#keys"),
  result = $("#letters");
keys.oninput = () => {
  result.textContent = transliterate(keys.value);
  for (const el of [keys, result]) {
    el.style.setProperty("--fit", "11cqw");
    const width = el.clientWidth;
    if (width && el.scrollWidth > width)
      el.style.setProperty("--fit", (10.8 * width) / el.scrollWidth + "cqw");
  }
};
for (const button of document.querySelectorAll(".presets button")) {
  button.onclick = () => {
    keys.value = button.textContent;
    keys.oninput();
  };
}
function setupDemo(id, open, close, active = false) {
  const section = $(id),
    panel = section.querySelector(".demo"),
    video = section.querySelector("video");
  const toggle = section.querySelector(".switch"),
    caption = section.querySelector("figcaption span");
  const original = caption.textContent;
  toggle.setAttribute("aria-controls", panel.id);
  function show() {
    video.pause();
    if (id === "#dancer" && !active) stopSound();
    toggle.setAttribute("aria-expanded", String(active));
    panel.hidden = !active;
    video.hidden = active;
    if (video.parentElement.classList.contains("recording")) video.parentElement.hidden = active;
    toggle.textContent = active ? close : open;
    caption.textContent =
      active && id !== "#bansh"
        ? id === "#dancer"
          ? "synthesized audio"
          : "drawing demo"
        : id === "#bansh" && !active
          ? "macOS recording · silent"
          : original;
    if (id === "#bansh") keys.oninput();
  }
  toggle.hidden = false;
  toggle.onclick = () => {
    active = !active;
    show();
  };
  show();
}
setupDemo("#bansh", "try typing ↗", "mac demo");
setupDemo("#painter", "try drawing ↗", "▷ terminal demo");
const paper = $(".paint canvas"),
  brush = paper.getContext("2d");
let last,
  point = [380, 173],
  color;
for (const [name, paint] of Object.entries({
  orange: "#ff6b0a",
  blue: "#00adff",
  green: "#79dd38",
  pink: "#ff77ad",
  white: "#ffffff",
})) {
  const button = document.createElement("button");
  button.setAttribute("aria-label", name);
  button.style.background = paint;
  $("#palette").append(button);
  button.onclick = () => {
    color = paint;
    for (const b of $("#palette").children) b.setAttribute("aria-pressed", String(b === button));
  };
  if (!color) button.click();
  else button.setAttribute("aria-pressed", "false");
}
function draw(a, b) {
  brush.lineWidth = Number($(".paint input").value) * 2;
  brush.strokeStyle = color;
  brush.lineCap = "round";
  brush.beginPath();
  brush.moveTo(...a);
  brush.lineTo(...b);
  brush.stroke();
}
function position(e) {
  const r = paper.getBoundingClientRect();
  return [((e.clientX - r.left) * 760) / r.width, ((e.clientY - r.top) * 346) / r.height];
}
paper.onpointerdown = (e) => {
  paper.setPointerCapture(e.pointerId);
  last = position(e);
  draw(last, last);
};
paper.onpointermove = (e) => {
  if (last) {
    const next = position(e);
    draw(last, next);
    last = next;
  }
};
paper.onlostpointercapture = () => (last = null);
let painting = false;
paper.onkeydown = (e) => {
  const delta = {
    ArrowRight: [8, 0],
    ArrowDown: [0, 8],
    ArrowLeft: [-8, 0],
    ArrowUp: [0, -8],
    " ": [0, 0],
  }[e.key];
  if (!delta) return;
  e.preventDefault();
  if (e.key === " ") painting = true;
  const next = point.map((x, i) => Math.max(0, Math.min(i ? 346 : 760, x + delta[i])));
  if (painting) draw(point, next);
  point = next;
  paper.style.background =
    "radial-gradient(circle at " +
    point[0] / 7.6 +
    "% " +
    point[1] / 3.46 +
    "%,white 3px,transparent 4px)";
};
paper.onkeyup = (e) => {
  if (e.key === " ") painting = false;
};
paper.onblur = () => {
  painting = false;
  paper.style.background = "";
};
$("#clear").onclick = () => brush.clearRect(0, 0, 760, 346);

const spectrum = $(".sound canvas"),
  pen = spectrum.getContext("2d");
let audio,
  interval,
  frame,
  circle = false;
function visualize(values) {
  pen.clearRect(0, 0, 800, 380);
  for (let i = 0; i < 72; i++) {
    const height = values ? values[i + 2] / 255 : 0.09 + 0.09 * (1 + sin(i * 0.38));
    pen.save();
    pen.fillStyle = "hsl(" + i * 4 + " 90% 60%)";
    if (circle) {
      pen.translate(400, 190);
      pen.rotate((i * PI) / 36);
      pen.fillRect(-3, 85, 6, 3 + height * 97);
    } else pen.fillRect((i * 800) / 72, 380, 9, -5 - height * 350);
    pen.restore();
  }
}
function stopSound() {
  clearInterval(interval);
  cancelAnimationFrame(frame);
  if (audio) audio.close();
  audio = null;
  $("#play").textContent = "▷ play sound";
  visualize();
}
$("#play").onclick = () => {
  if (audio) return stopSound();
  audio = new AudioContext();
  const analyser = audio.createAnalyser();
  analyser.fftSize = 2048;
  analyser.connect(audio.destination);
  let index = 0;
  function note() {
    const o = audio.createOscillator(),
      gain = audio.createGain(),
      t = audio.currentTime;
    o.frequency.value = [196, 293.66, 392, 587.33, 493.88, 783.99, 392, 293.66][index++ % 8];
    o.type = "triangle";
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.085, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    o.connect(gain).connect(analyser);
    o.start();
    o.stop(t + 1);
  }
  note();
  interval = setInterval(note, 270);
  $("#play").textContent = "■ stop sound";
  const data = new Uint8Array(analyser.frequencyBinCount);
  function tick() {
    analyser.getByteFrequencyData(data);
    visualize(data);
    frame = requestAnimationFrame(tick);
  }
  tick();
};
$("#view").onclick = () => {
  circle = !circle;
  $("#view").textContent = circle ? "switch to bars" : "switch to circle";
  if (!audio) visualize();
};
setupDemo("#dancer", "try with sound ↗", "▷ desktop demo");
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopSound();
});
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting && audio) stopSound();
}).observe(spectrum);

// Native controls stay available if the browser declines autoplay or the visitor pauses.
for (const video of document.querySelectorAll("video")) {
  const player = document.createElement("div");
  player.className = "recording";
  video.before(player);
  const still = document.createElement("img");
  still.src = video.poster;
  still.alt = video.getAttribute("aria-label").replace(", silent", "");
  player.append(video, still);
  player.hidden = video.hidden;
  video.muted = true;
  let onscreen = false,
    manualPause = false,
    automaticPause = false;
  function sync() {
    if (!onscreen || document.hidden || video.hidden) {
      if (!video.paused) {
        automaticPause = true;
        video.pause();
      }
    } else if (!manualPause && !reduced.matches && video.paused) {
      video.play().catch(() => {
        video.controls = true;
      });
    }
  }
  video.addEventListener("pause", () => {
    if (!automaticPause && !video.hidden && onscreen && !document.hidden) manualPause = true;
    automaticPause = false;
  });
  video.addEventListener("play", () => {
    manualPause = false;
    automaticPause = false;
  });
  new IntersectionObserver(
    ([entry]) => {
      onscreen = entry.isIntersecting && entry.intersectionRatio >= 0.25;
      sync();
    },
    { threshold: [0, 0.25] },
  ).observe(video);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      automaticPause = true;
      video.pause();
    } else sync();
  });
}
