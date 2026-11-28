/* Turkey Run — Escape Thanksgiving.
 * Original offline canvas arcade game. No network, no assets, no libraries.
 * You are a turkey on Thanksgiving morning. The farmer is coming for you.
 * Dodge the oven and the carving knife, grab corn, dash when the farmer
 * closes in, and run 1200 m to the safety of the forest.
 */
"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = 960, H = 540;
const WIN_DISTANCE = 1200;
const params = new URLSearchParams(location.search);

// ---------- state ----------
const game = {
  state: "title", // title | playing | paused | caught | escaped
  score: 0,
  distance: 0,
  lives: 3,
  speed: 210,          // px/s world scroll
  farmerGap: 190,      // px between farmer and turkey; 0 = caught
  dashCd: 0,
  dashTime: 0,
  invuln: 0,
  time: 0,
  spawnT: 0,
  cornT: 0,
  shake: 0,
  muted: false,
  best: 0,
  turkey: { x: 170, y: 270, r: 26, vx: 0, vy: 0, tx: null, ty: null, flap: 0 },
  obstacles: [],   // {kind:'oven'|'knife', x, y, w, h, vy, phase}
  pickups: [],     // {kind:'corn'|'feather', x, y, phase}
  particles: [],   // {x,y,vx,vy,life,color,size}
  clouds: [],
  trees: [],
  message: "",
  messageT: 0,
};
for (let i = 0; i < 5; i++) game.clouds.push({ x: Math.random() * W, y: 30 + Math.random() * 90, s: 0.6 + Math.random() * 0.8 });
for (let i = 0; i < 9; i++) game.trees.push({ x: Math.random() * W, h: 46 + Math.random() * 40 });

// ---------- audio (procedural WebAudio, no files) ----------
let actx = null;
function beep(freq, dur, type, vol, slide) {
  if (game.muted) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), actx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.12, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + dur);
  } catch (e) { /* audio unavailable: game still plays */ }
}
const sfx = {
  gobble() { beep(420, 0.09, "square", 0.08); setTimeout(() => beep(300, 0.12, "square", 0.08), 90); },
  corn() { beep(880, 0.08, "sine", 0.12, 1320); },
  feather() { beep(660, 0.1, "triangle", 0.12, 990); setTimeout(() => beep(990, 0.14, "triangle", 0.1, 1480), 90); },
  hit() { beep(160, 0.25, "sawtooth", 0.16, 60); },
  dash() { beep(300, 0.16, "sine", 0.1, 900); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22, "triangle", 0.12), i * 130)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.25, "sawtooth", 0.09), i * 150)); },
};

// ---------- helpers ----------
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function rand(a, b) { return a + Math.random() * (b - a); }
function circleRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = clamp(cx, rx, rx + rw), ny = clamp(cy, ry, ry + rh);
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = rand(40, 220);
    game.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: rand(0.4, 0.9), color, size: rand(3, 7) });
  }
}
function flash(msg) { game.message = msg; game.messageT = 2.2; }

// ---------- spawning ----------
function spawnObstacle() {
  const kind = Math.random() < 0.5 ? "oven" : "knife";
  if (kind === "oven") {
    const h = rand(120, 210);
    game.obstacles.push({ kind, x: W + 40, y: H - 56 - h, w: 74, h, vy: 0, phase: rand(0, 6) });
  } else {
    const y = rand(110, H - 190);
    game.obstacles.push({ kind, x: W + 40, y, w: 96, h: 34, vy: rand(-70, 70), phase: rand(0, 6) });
  }
}
function spawnPickup() {
  const kind = Math.random() < 0.82 ? "corn" : "feather";
  game.pickups.push({ kind, x: W + 30, y: rand(90, H - 110), phase: rand(0, 6) });
}
function demoPreset() {
  // Fixed, readable mid-run scene for the gameplay screenshot.
  game.score = 1250; game.distance = 486; game.lives = 2; game.farmerGap = 105;
  game.obstacles = [
    { kind: "oven", x: 640, y: H - 56 - 170, w: 74, h: 170, vy: 0, phase: 1 },
    { kind: "knife", x: 820, y: 190, w: 96, h: 34, vy: 40, phase: 2 },
    { kind: "oven", x: 470, y: H - 56 - 130, w: 74, h: 130, vy: 0, phase: 3 },
  ];
  game.pickups = [
    { kind: "corn", x: 420, y: 190, phase: 0 },
    { kind: "corn", x: 560, y: 320, phase: 1 },
    { kind: "feather", x: 760, y: 120, phase: 2 },
  ];
}

// ---------- flow ----------
function startGame() {
  game.state = "playing";
  game.score = 0; game.distance = 0; game.lives = 3;
  game.speed = 210; game.farmerGap = 190;
  game.dashCd = 0; game.dashTime = 0; game.invuln = 0;
  game.obstacles = []; game.pickups = []; game.particles = [];
  game.turkey.x = 170; game.turkey.y = 270; game.turkey.tx = null;
  game.spawnT = 0.4; game.cornT = 0.8;
  flash("RUN! The farmer is coming!");
  sfx.gobble();
  updateButtons();
}
function endGame(escaped) {
  game.state = escaped ? "escaped" : "caught";
  game.best = Math.max(game.best, game.score);
  if (escaped) { sfx.win(); burst(game.turkey.x, game.turkey.y, "#ffd94d", 40); }
  else sfx.lose();
  updateButtons();
}
function loseLife(reason) {
  if (game.invuln > 0 || game.state !== "playing") return;
  game.lives -= 1;
  game.invuln = 1.6;
  game.shake = 10;
  game.farmerGap = Math.max(30, game.farmerGap - 70);
  burst(game.turkey.x, game.turkey.y, "#ff5a3c", 24);
  sfx.hit();
  flash(reason);
  if (game.lives <= 0) endGame(false);
}
function dash() {
  if (game.state !== "playing" || game.dashCd > 0) return;
  game.dashCd = 2.2; game.dashTime = 0.28; game.invuln = Math.max(game.invuln, 0.3);
  game.farmerGap = Math.min(260, game.farmerGap + 55);
  burst(game.turkey.x - 20, game.turkey.y, "#ffffff", 12);
  sfx.dash();
}

// ---------- input ----------
const keys = {};
addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
  keys[e.key.toLowerCase()] = true;
  if (e.key === "Enter" && (game.state === "title" || game.state === "caught" || game.state === "escaped")) startGame();
  if (e.key === " ") dash();
  if (e.key.toLowerCase() === "p") togglePause();
  if (e.key.toLowerCase() === "m") toggleMute();
});
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener("pointerdown", (e) => {
  const p = canvasPos(e);
  if (game.state === "playing") { game.turkey.tx = p.x; game.turkey.ty = p.y; }
  else if (game.state === "title" || game.state === "caught" || game.state === "escaped") {
    if (p.y > 400 && p.y < 452 && p.x > W / 2 - 130 && p.x < W / 2 + 130) startGame();
  }
});
canvas.addEventListener("pointermove", (e) => {
  if (game.state === "playing" && e.buttons) {
    const p = canvasPos(e); game.turkey.tx = p.x; game.turkey.ty = p.y;
  }
});

const btnStart = document.getElementById("btn-start");
const btnPause = document.getElementById("btn-pause");
const btnMute = document.getElementById("btn-mute");
function updateButtons() {
  btnStart.textContent = game.state === "playing" ? "↻ Restart" : "▶ Start / Restart";
  btnPause.textContent = game.state === "paused" ? "▶ Resume" : "⏸ Pause";
}
function togglePause() {
  if (game.state === "playing") { game.state = "paused"; }
  else if (game.state === "paused") { game.state = "playing"; }
  updateButtons();
}
function toggleMute() {
  game.muted = !game.muted;
  btnMute.textContent = game.muted ? "🔇 Sound: Off" : "🔊 Sound: On";
}
btnStart.addEventListener("click", startGame);
btnPause.addEventListener("click", togglePause);
btnMute.addEventListener("click", toggleMute);

// ---------- update ----------
function update(dt) {
  game.time += dt;
  for (const c of game.clouds) { c.x -= 12 * dt; if (c.x < -90) { c.x = W + 60; c.y = 30 + Math.random() * 90; } }
  for (const t of game.trees) { t.x -= game.speed * 0.6 * dt; if (t.x < -40) { t.x = W + rand(20, 160); t.h = 46 + Math.random() * 40; } }
  for (const p of game.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt; }
  game.particles = game.particles.filter((p) => p.life > 0);
  if (game.messageT > 0) game.messageT -= dt;
  if (game.shake > 0) game.shake = Math.max(0, game.shake - 40 * dt);
  if (game.dashCd > 0) game.dashCd -= dt;
  if (game.dashTime > 0) game.dashTime -= dt;
  if (game.invuln > 0) game.invuln -= dt;
  if (game.state !== "playing") return;

  const t = game.turkey;
  const sp = 330 + (game.dashTime > 0 ? 340 : 0);
  let mx = 0, my = 0;
  if (keys["arrowleft"] || keys["a"]) mx -= 1;
  if (keys["arrowright"] || keys["d"]) mx += 1;
  if (keys["arrowup"] || keys["w"]) my -= 1;
  if (keys["arrowdown"] || keys["s"]) my += 1;
  if (mx || my) { t.tx = null; const n = Math.hypot(mx, my); t.x += (mx / n) * sp * dt; t.y += (my / n) * sp * dt; }
  else if (t.tx !== null && t.ty !== null) {
    const dx = t.tx - t.x, dy = t.ty - t.y, d = Math.hypot(dx, dy);
    if (d < 8) { t.tx = null; } else { t.x += (dx / d) * sp * dt; t.y += (dy / d) * sp * dt; }
  }
  t.x = clamp(t.x, 50, W - 60); t.y = clamp(t.y, 70, H - 80);
  t.flap += dt * (game.dashTime > 0 ? 26 : 12);

  // world scroll + score
  game.speed = Math.min(360, 210 + game.distance * 0.09);
  const distGain = game.speed * dt * 0.12; // ~25-43 m/s of running
  game.distance += distGain;
  game.score += distGain * 1.0;
  if (game.distance >= WIN_DISTANCE) { game.distance = WIN_DISTANCE; endGame(true); return; }

  // the farmer: he gains when you dawdle near the left edge, loses ground when you run right / dash
  const pressure = (t.x < 150 ? 26 : t.x > 420 ? -14 : 4);
  game.farmerGap = clamp(game.farmerGap - pressure * dt, 0, 260);
  if (game.farmerGap <= 0) { endGame(false); return; }

  // spawning
  game.spawnT -= dt;
  if (game.spawnT <= 0) { spawnObstacle(); game.spawnT = rand(0.85, 1.5) * (210 / game.speed); }
  game.cornT -= dt;
  if (game.cornT <= 0) { spawnPickup(); game.cornT = rand(0.9, 1.8); }

  for (const o of game.obstacles) {
    o.x -= game.speed * dt;
    if (o.kind === "knife") o.y += o.vy * dt + Math.sin(game.time * 2 + o.phase) * 24 * dt;
    if (o.kind === "knife") o.y = clamp(o.y, 90, H - 100);
  }
  game.obstacles = game.obstacles.filter((o) => o.x + o.w > -60);
  for (const p of game.pickups) { p.x -= game.speed * dt; p.phase += dt * 3; }
  game.pickups = game.pickups.filter((p) => p.x > -30);

  // collisions
  for (const o of game.obstacles) {
    if (o.kind === "oven") {
      if (circleRect(t.x, t.y, t.r - 4, o.x + 4, o.y, o.w - 8, o.h)) { loseLife("TOO HOT! The oven singed your feathers!"); o.x = -999; }
    } else {
      if (circleRect(t.x, t.y, t.r - 4, o.x, o.y, o.w, o.h)) { loseLife("OUCH! The carving knife nicked you!"); o.x = -999; }
    }
    if (game.state !== "playing") return;
  }
  for (const p of game.pickups) {
    const dx = p.x - t.x, dy = p.y + Math.sin(p.phase) * 4 - t.y;
    if (dx * dx + dy * dy < (t.r + 16) * (t.r + 16)) {
      if (p.kind === "corn") { game.score += 100; game.farmerGap = Math.min(260, game.farmerGap + 12); flash("+100  Corn!"); sfx.corn(); }
      else { game.score += 250; game.lives = Math.min(3, game.lives + 1); flash("+250  Golden feather! +1 ❤"); sfx.feather(); }
      burst(p.x, p.y, p.kind === "corn" ? "#ffd94d" : "#fff3b0", 14);
      p.x = -999;
    }
  }
  game.pickups = game.pickups.filter((p) => p.x > -30);
}

// ---------- drawing ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawTurkey(x, y, r, flap) {
  const wob = Math.sin(flap) * 3;
  // tail feathers
  ctx.save(); ctx.translate(x - r * 0.7, y - r * 0.2);
  for (let i = -2; i <= 2; i++) {
    ctx.save(); ctx.rotate(i * 0.42);
    ctx.fillStyle = ["#a35d1e", "#c97b2d", "#8a4b16"][Math.abs(i) % 3];
    ctx.beginPath(); ctx.ellipse(-r * 0.9, 0, r * 0.55, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // wings
  ctx.fillStyle = "#8a4b16";
  ctx.beginPath(); ctx.ellipse(x - 4, y + 4 + wob, r * 0.62, r * 0.4, -0.4, 0, Math.PI * 2); ctx.fill();
  // body
  const g = ctx.createRadialGradient(x - 6, y - 8, 4, x, y, r + 4);
  g.addColorStop(0, "#c98a4b"); g.addColorStop(1, "#7a4a1c");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x, y, r * 0.95, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
  // head
  ctx.fillStyle = "#a5672e";
  ctx.beginPath(); ctx.arc(x + r * 0.72, y - r * 0.62, r * 0.42, 0, Math.PI * 2); ctx.fill();
  // wattle + beak
  ctx.fillStyle = "#d92626";
  ctx.beginPath(); ctx.ellipse(x + r * 0.86, y - r * 0.28, r * 0.14, r * 0.24, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2a007";
  ctx.beginPath(); ctx.moveTo(x + r * 1.05, y - r * 0.66); ctx.lineTo(x + r * 1.42, y - r * 0.5); ctx.lineTo(x + r * 1.02, y - r * 0.38); ctx.closePath(); ctx.fill();
  // eye
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x + r * 0.8, y - r * 0.72, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(x + r * 0.84, y - r * 0.72, r * 0.06, 0, Math.PI * 2); ctx.fill();
  // legs
  ctx.strokeStyle = "#f2a007"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 8, y + r * 0.78); ctx.lineTo(x - 8 + wob, y + r * 1.15); ctx.moveTo(x + 8, y + r * 0.78); ctx.lineTo(x + 8 - wob, y + r * 1.15); ctx.stroke();
}
function drawFarmer(x, y) {
  // grumpy farmer in overalls, chasing from the left
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "#3b5bdb"; // overalls
  roundRect(-16, -6, 32, 52, 8); ctx.fill();
  ctx.fillStyle = "#e03131"; // shirt
  roundRect(-18, -34, 36, 34, 8); ctx.fill();
  ctx.fillStyle = "#f2c89b"; // head
  ctx.beginPath(); ctx.arc(0, -50, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2d13d"; // straw hat
  ctx.beginPath(); ctx.ellipse(0, -60, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2d13d"; ctx.beginPath(); ctx.arc(0, -62, 14, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(6, -52, 2.5, 0, Math.PI * 2); ctx.fill(); // eye
  ctx.strokeStyle = "#7a4a1c"; ctx.lineWidth = 3; // beard
  ctx.beginPath(); ctx.arc(0, -44, 10, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.strokeStyle = "#3b5bdb"; ctx.lineWidth = 7; // legs mid-stride
  const s = Math.sin(game.time * 14) * 12;
  ctx.beginPath(); ctx.moveTo(-6, 44); ctx.lineTo(-6 + s, 78); ctx.moveTo(6, 44); ctx.lineTo(6 - s, 78); ctx.stroke();
  ctx.restore();
}
function drawOven(o) {
  ctx.fillStyle = "#4a4a52"; roundRect(o.x, o.y, o.w, o.h, 8); ctx.fill();
  ctx.fillStyle = "#2b2b31"; roundRect(o.x + 6, o.y + 8, o.w - 12, o.h * 0.45, 6); ctx.fill();
  // fire glow inside window
  const flick = 0.6 + Math.sin(game.time * 9 + o.phase) * 0.25;
  ctx.fillStyle = `rgba(255,${Math.floor(120 + 60 * flick)},30,${0.75 * flick + 0.2})`;
  roundRect(o.x + 12, o.y + 14, o.w - 24, o.h * 0.45 - 12, 4); ctx.fill();
  ctx.fillStyle = "#d8d8de"; ctx.fillRect(o.x + 8, o.y + o.h * 0.55, o.w - 16, 6);
  ctx.fillStyle = "#ffdf6b";
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(o.x + 18 + i * 20, o.y + o.h * 0.72, 5, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#fff"; ctx.font = "bold 15px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("🔥 OVEN", o.x + o.w / 2, o.y + o.h - 12);
}
function drawKnife(o) {
  ctx.save(); ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
  ctx.rotate(Math.sin(game.time * 2 + o.phase) * 0.12);
  ctx.fillStyle = "#c0c8d4"; // blade
  ctx.beginPath(); ctx.moveTo(-48, -8); ctx.lineTo(28, -13); ctx.lineTo(48, 0); ctx.lineTo(28, 13); ctx.lineTo(-48, 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#5b3a1e"; roundRect(-48, -8, 22, 16, 4); ctx.fill(); // handle
  ctx.fillStyle = "#e03131"; ctx.font = "bold 13px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("KNIFE!", 0, -20);
  ctx.restore();
}
function drawCorn(p) {
  const bob = Math.sin(p.phase) * 4;
  ctx.save(); ctx.translate(p.x, p.y + bob);
  ctx.fillStyle = "#2f9e44";
  ctx.beginPath(); ctx.ellipse(-10, 0, 7, 18, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(10, 0, 7, 18, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffd94d";
  ctx.beginPath(); ctx.ellipse(0, 0, 10, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e8a33d";
  for (let i = -1; i <= 1; i++) { ctx.fillRect(i * 6 - 1, -12, 2, 24); }
  ctx.restore();
}
function drawFeather(p) {
  const bob = Math.sin(p.phase) * 5;
  ctx.save(); ctx.translate(p.x, p.y + bob); ctx.rotate(Math.sin(p.phase * 0.5) * 0.3);
  ctx.fillStyle = "#ffd94d";
  ctx.beginPath(); ctx.ellipse(0, 0, 9, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff3b0"; ctx.beginPath(); ctx.ellipse(0, -4, 4, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#8ec9ee"); sky.addColorStop(0.55, "#cfeeb0"); sky.addColorStop(1, "#7ec850");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // sun
  ctx.fillStyle = "#ffd94d"; ctx.beginPath(); ctx.arc(840, 66, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,217,77,.35)"; ctx.beginPath(); ctx.arc(840, 66, 50, 0, Math.PI * 2); ctx.fill();
  for (const c of game.clouds) {
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.beginPath(); ctx.ellipse(c.x, c.y, 44 * c.s, 16 * c.s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(c.x + 26 * c.s, c.y + 6, 30 * c.s, 12 * c.s, 0, 0, Math.PI * 2); ctx.fill();
  }
  // distant hills + trees
  ctx.fillStyle = "#6ab04c"; ctx.beginPath(); ctx.ellipse(180, H - 40, 320, 70, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#5da244"; ctx.beginPath(); ctx.ellipse(780, H - 30, 360, 80, 0, Math.PI, 0); ctx.fill();
  for (const t of game.trees) {
    ctx.fillStyle = "#5b3a1e"; ctx.fillRect(t.x - 4, H - 56 - t.h * 0.45, 8, t.h * 0.45);
    ctx.fillStyle = "#2f7d32"; ctx.beginPath(); ctx.arc(t.x, H - 56 - t.h * 0.5, t.h * 0.42, 0, Math.PI * 2); ctx.fill();
  }
  // ground
  ctx.fillStyle = "#a97c50"; ctx.fillRect(0, H - 56, W, 56);
  ctx.fillStyle = "#8a5a2b"; ctx.fillRect(0, H - 56, W, 6);
  ctx.fillStyle = "rgba(0,0,0,.12)";
  for (let x = 0; x < W; x += 90) ctx.fillRect(x + ((game.time * 40) % 90), H - 40, 26, 4);
}
function drawHUD() {
  ctx.save();
  ctx.fillStyle = "rgba(20,16,8,.72)"; roundRect(12, 10, 560, 44, 10); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "bold 19px system-ui, sans-serif"; ctx.textAlign = "left";
  ctx.fillText(`SCORE  ${Math.floor(game.score)}`, 26, 39);
  ctx.fillText(`DIST  ${Math.floor(game.distance)} / ${WIN_DISTANCE} m`, 210, 39);
  ctx.fillStyle = "#ff6b81";
  ctx.fillText("❤".repeat(game.lives) + "♡".repeat(Math.max(0, 3 - game.lives)), 448, 39);
  // farmer danger meter
  ctx.fillStyle = "rgba(20,16,8,.72)"; roundRect(W - 260, 10, 248, 44, 10); ctx.fill();
  ctx.fillStyle = "#ffd94d"; ctx.font = "bold 14px system-ui, sans-serif";
  ctx.fillText("👨‍🌾 FARMER", W - 248, 29);
  const danger = 1 - game.farmerGap / 260;
  ctx.fillStyle = "#333"; roundRect(W - 248, 34, 224, 10, 5); ctx.fill();
  ctx.fillStyle = danger > 0.66 ? "#e03131" : danger > 0.33 ? "#f2a007" : "#2f9e44";
  roundRect(W - 248, 34, Math.max(8, 224 * danger), 10, 5); ctx.fill();
  // dash cooldown (left, below the HUD bar — clear of the sun)
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(20,16,8,.72)"; roundRect(12, 62, 190, 26, 8); ctx.fill();
  if (game.dashCd > 0) {
    ctx.fillStyle = "#fff"; ctx.font = "bold 14px system-ui, sans-serif";
    ctx.fillText(`DASH … ${game.dashCd.toFixed(1)}s`, 24, 80);
  } else {
    ctx.fillStyle = "#b6f09c"; ctx.font = "bold 14px system-ui, sans-serif";
    ctx.fillText("DASH READY — SPACE", 24, 80);
  }
  // distance progress bar: how far to the forest (1200 m)
  ctx.fillStyle = "rgba(20,16,8,.72)"; roundRect(12, 96, W - 24, 16, 8); ctx.fill();
  ctx.fillStyle = "#2f9e44"; roundRect(16, 100, Math.max(8, (W - 32) * (game.distance / WIN_DISTANCE)), 8, 4); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "bold 12px system-ui, sans-serif"; ctx.textAlign = "right";
  ctx.fillText("🌲 FOREST", W - 20, 108);
  ctx.textAlign = "left";
  ctx.fillText(`${Math.floor(game.distance)} m`, 22, 108);
  ctx.restore();
  if (game.messageT > 0) {
    ctx.save(); ctx.globalAlpha = Math.min(1, game.messageT);
    ctx.fillStyle = "#fff"; ctx.font = "bold 24px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 5;
    ctx.strokeText(game.message, W / 2, 120); ctx.fillText(game.message, W / 2, 120);
    ctx.restore();
  }
}
function drawButton(label, y) {
  ctx.fillStyle = "#e8a33d"; roundRect(W / 2 - 130, y, 260, 52, 26); ctx.fill();
  ctx.fillStyle = "#3a2200"; ctx.font = "bold 22px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText(label, W / 2, y + 34);
}
function drawTitle() {
  ctx.save();
  ctx.fillStyle = "rgba(30,20,8,.45)"; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff"; ctx.font = "bold 64px system-ui, sans-serif";
  ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.lineWidth = 8;
  ctx.strokeText("🦃 TURKEY RUN", W / 2, 120); ctx.fillText("🦃 TURKEY RUN", W / 2, 120);
  ctx.fillStyle = "#ffd94d"; ctx.font = "bold 28px system-ui, sans-serif";
  ctx.fillText("Escape Thanksgiving — outrun the farmer!", W / 2, 162);
  drawTurkey(W / 2, 268, 52, game.time * 6);
  ctx.fillStyle = "#fff"; ctx.font = "19px system-ui, sans-serif";
  ctx.fillText("Dodge the oven 🔥 and the carving knife 🔪. Grab corn (+100), golden feathers (+250, +1 ❤).", W / 2, 356);
  ctx.fillText("Reach 1200 m to reach the forest and be FREE. 3 lives — the farmer catches you if he closes in.", W / 2, 384);
  ctx.fillStyle = "#ffe9a8"; ctx.font = "bold 17px system-ui, sans-serif";
  ctx.fillText("Move: WASD / Arrow keys / mouse (click or drag)   •   Dash: SPACE   •   Pause: P   •   Mute: M", W / 2, 480);
  drawButton("▶  START RUNNING", 400);
  ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = "15px system-ui, sans-serif";
  ctx.fillText("An original game — no network, no downloads, plays offline in your browser.", W / 2, 512);
  ctx.restore();
}
function drawEnd(escaped) {
  ctx.save();
  ctx.fillStyle = escaped ? "rgba(20,60,25,.55)" : "rgba(40,10,5,.55)";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  if (escaped) {
    drawTurkey(W / 2, 220, 56, game.time * 6);
    ctx.fillStyle = "#b6f09c"; ctx.font = "bold 58px system-ui, sans-serif";
    ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 8;
    ctx.strokeText("🎉 YOU ESCAPED!", W / 2, 120); ctx.fillText("🎉 YOU ESCAPED!", W / 2, 120);
    ctx.fillStyle = "#fff"; ctx.font = "22px system-ui, sans-serif";
    ctx.fillText("You made it to the forest — no Thanksgiving dinner for you!", W / 2, 320);
  } else {
    drawFarmer(W / 2 - 40, 260);
    drawTurkey(W / 2 + 90, 280, 34, 2);
    ctx.fillStyle = "#ffb3b3"; ctx.font = "bold 58px system-ui, sans-serif";
    ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 8;
    ctx.strokeText("😱 CAUGHT!", W / 2, 120); ctx.fillText("😱 CAUGHT!", W / 2, 120);
    ctx.fillStyle = "#fff"; ctx.font = "22px system-ui, sans-serif";
    ctx.fillText("The farmer got you… better luck next Thanksgiving!", W / 2, 340);
  }
  ctx.fillStyle = "#ffd94d"; ctx.font = "bold 26px system-ui, sans-serif";
  ctx.fillText(`Final score: ${Math.floor(game.score)}   •   Distance: ${Math.floor(game.distance)} m   •   Best: ${Math.floor(game.best)}`, W / 2, 378);
  drawButton("↻  PLAY AGAIN", 400);
  ctx.restore();
}
function drawPaused() {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff"; ctx.font = "bold 48px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("⏸ PAUSED", W / 2, H / 2);
  ctx.font = "20px system-ui, sans-serif";
  ctx.fillText("Press P or the Resume button to keep running.", W / 2, H / 2 + 40);
  ctx.restore();
}
function render() {
  ctx.save();
  if (game.shake > 0) ctx.translate(rand(-game.shake, game.shake), rand(-game.shake, game.shake));
  drawBackground();
  for (const p of game.pickups) { if (p.kind === "corn") drawCorn(p); else drawFeather(p); }
  for (const o of game.obstacles) { if (o.kind === "oven") drawOven(o); else drawKnife(o); }
  for (const pt of game.particles) {
    ctx.globalAlpha = Math.max(0, pt.life); ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // farmer chases from the left
  const farmerX = game.turkey.x - game.farmerGap - 30;
  if (game.state !== "title") drawFarmer(farmerX, game.turkey.y + 6);
  const blink = game.invuln > 0 && Math.floor(game.time * 12) % 2 === 0;
  if (!blink) drawTurkey(game.turkey.x, game.turkey.y, game.turkey.r, game.turkey.flap);
  if (game.state === "playing" || game.state === "paused") drawHUD();
  if (game.state === "title") drawTitle();
  if (game.state === "caught") drawEnd(false);
  if (game.state === "escaped") drawEnd(true);
  if (game.state === "paused") drawPaused();
  ctx.restore();
}

// ---------- screenshot hooks (URL params) ----------
(function initFromParams() {
  const screen = params.get("screen");
  if (screen === "play") { game.state = "playing"; demoPreset(); }
  else if (screen === "caught") { game.state = "caught"; game.score = 980; game.distance = 642; game.lives = 0; game.best = 1250; }
  else if (screen === "escaped") { game.state = "escaped"; game.score = 3420; game.distance = WIN_DISTANCE; game.lives = 2; game.best = 3420; }
  else if (screen === "title") { game.state = "title"; }
  if (params.get("autoplay") === "1") startGame();
})();

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
updateButtons();
requestAnimationFrame(frame);
