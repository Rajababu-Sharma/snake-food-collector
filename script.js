"use strict";

/* =====================================================================
   1. CONSTANTS AND CONFIGURATION
   ===================================================================== */
const CELL = 24;                 // size of one grid cell in pixels
const COLS = 30, ROWS = 30;      // grid dimensions (30 x 30 = 720 x 720 px)
const FOODS_PER_LEVEL = 5;       // foods needed to advance one level
const BASE_DELAY = 150;          // ms per move at level 1
const MIN_DELAY = 60;            // fastest possible speed (ms per move)
const SPEED_STEP = 10;           // speed-up per level (ms)
const BONUS_LIFETIME = 6000;     // bonus food disappears after 6 s
const BONUS_CHANCE = 0.25;       // chance a bonus appears after eating food
const OBSTACLES_PER_LEVEL = 3;   // extra obstacles added at every level
const MAX_OBSTACLES = 24;
const MAX_FRAME_TIME = 250;      // longest time (ms) one frame may add, so a lag spike can't skip many moves

/* =====================================================================
   2. DOM REFERENCES AND GAME STATE
   ===================================================================== */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const overlay = document.getElementById("overlay");
const ovTitle = document.getElementById("ovTitle");
const ovText = document.getElementById("ovText");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const muteBtn = document.getElementById("muteBtn");
const el = {
  score: document.getElementById("score"),
  high: document.getElementById("high"),
  level: document.getElementById("level"),
};

let snake, dir, dirQueue, food, bonus, obstacles;
let score, level, eaten, highScore, state;      // state: "ready" | "running" | "paused" | "over"
let lastTime = 0, accumulator = 0;
let gameTime = 0;                // ms actually played (stands still while paused)
let beatBest = false;            // true once this game has passed the old high score
let audioCtx = null;
let muted = false;               // true = no sound effects

/* =====================================================================
   3. HELPER FUNCTIONS
   ===================================================================== */

/** Read the saved high score (safe if storage is blocked). */
function loadHighScore() {
  try { return parseInt(localStorage.getItem("snakeFoodHigh") || "0", 10) || 0; }
  catch (e) { return 0; }
}

/** Save the high score. */
function saveHighScore(v) {
  try { localStorage.setItem("snakeFoodHigh", String(v)); } catch (e) { /* ignore */ }
}

/** Read the saved sound setting (safe if storage is blocked). */
function loadMuted() {
  try { return localStorage.getItem("snakeFoodMuted") === "1"; }
  catch (e) { return false; }
}

/** Turn sound off / on, update the button and remember the choice. */
function setMuted(v) {
  muted = v;
  muteBtn.textContent = muted ? "🔇" : "🔊";
  muteBtn.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
  try { localStorage.setItem("snakeFoodMuted", muted ? "1" : "0"); } catch (e) { /* ignore */ }
}

/** Current delay between snake moves – decreases as level increases. */
function currentDelay() {
  return Math.max(MIN_DELAY, BASE_DELAY - (level - 1) * SPEED_STEP);
}

/** True when the cell (x, y) is occupied by snake, obstacle, food or bonus. */
function isOccupied(x, y) {
  if (snake.some(s => s.x === x && s.y === y)) return true;
  if (obstacles.some(o => o.x === x && o.y === y)) return true;
  if (food && food.x === x && food.y === y) return true;
  if (bonus && bonus.x === x && bonus.y === y) return true;
  return false;
}

/** Return a random free cell (never on top of anything). */
function randomFreeCell(avoidNearHead = false) {
  for (let tries = 0; tries < 500; tries++) {
    const x = Math.floor(Math.random() * COLS);
    const y = Math.floor(Math.random() * ROWS);
    if (isOccupied(x, y)) continue;
    // keep new obstacles away from the head so the player always has time to react
    if (avoidNearHead) {
      const h = snake[0];
      if (Math.abs(h.x - x) + Math.abs(h.y - y) < 6) continue;
    }
    return { x, y };
  }
  // nearly full board: random tries failed, so look at every cell instead
  if (avoidNearHead) return null;
  const free = [];
  for (let x = 0; x < COLS; x++) {
    for (let y = 0; y < ROWS; y++) if (!isOccupied(x, y)) free.push({ x, y });
  }
  return free.length ? free[Math.floor(Math.random() * free.length)] : null;
}

/** Short beep using the Web Audio API (no sound files needed). */
function beep(freq, duration = 0.08, type = "square") {
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.value = 0.05;
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + duration);
  } catch (e) { /* audio not available */ }
}

/** Refresh the score board. */
function updateHud() {
  el.score.textContent = score;
  el.high.textContent = highScore;
  el.level.textContent = level;
}

/* =====================================================================
   4. GAME SET-UP AND RESET
   ===================================================================== */

/** Reset every variable to start a fresh game. */
function resetGame() {
  snake = [{ x: 15, y: 15 }, { x: 14, y: 15 }, { x: 13, y: 15 }]; // head first
  dir = { x: 1, y: 0 };            // moving right
  dirQueue = [];                    // buffered key presses
  obstacles = [];
  bonus = null;
  food = null;
  food = randomFreeCell();
  score = 0; level = 1; eaten = 0;
  accumulator = 0;
  gameTime = 0;
  beatBest = false;
  updateHud();
}

/** Start (or restart) the game from the overlay button. */
function startGame() {
  resetGame();
  state = "running";
  overlay.classList.add("hidden");
  beep(520, 0.1);
}

/** Show the overlay with a title and message. */
function showOverlay(title, html, btnLabel) {
  ovTitle.textContent = title;
  ovText.innerHTML = html;
  startBtn.textContent = btnLabel;
  overlay.classList.remove("hidden");
}

/* =====================================================================
   5. INPUT HANDLING
   ===================================================================== */

/** Queue a direction change. Reversing straight back is not allowed. */
function setDirection(nx, ny) {
  if (state !== "running") return;
  // compare with the last queued direction (or the current one)
  const last = dirQueue.length ? dirQueue[dirQueue.length - 1] : dir;
  if (nx === -last.x && ny === -last.y) return;   // 180° turn is illegal
  if (nx === last.x && ny === last.y) return;     // same direction – ignore
  if (dirQueue.length < 3) dirQueue.push({ x: nx, y: ny });
}

/** Pause / resume. */
function togglePause() {
  if (state === "running") {
    state = "paused";
    showOverlay("Paused", "", "Resume");
  } else if (state === "paused") {
    state = "running";
    overlay.classList.add("hidden");
    lastTime = performance.now();
  }
}

// Pause automatically when the player leaves the tab
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "running") togglePause();
});

document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;   // leave browser shortcuts alone
  const k = e.key.toLowerCase();
  const map = {
    arrowup: [0, -1], w: [0, -1],
    arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0],
    arrowright: [1, 0], d: [1, 0],
  };
  if (map[k]) { e.preventDefault(); setDirection(...map[k]); }
  else if (k === "p" || k === " ") {
    e.preventDefault();
    if (state === "ready" || state === "over") startGame(); else togglePause();
  } else if (k === "m") {
    if (!e.repeat) setMuted(!muted);   // holding the key toggles only once
  } else if (k === "enter" && (state === "ready" || state === "over")) startGame();
});

startBtn.addEventListener("click", () => {
  if (state === "paused") togglePause(); else startGame();
});

// Mute button in the top bar
muteBtn.addEventListener("click", () => {
  setMuted(!muted);
  muteBtn.blur();                  // so Space / Enter don't press it again
});

// Pause button in the top bar (touch devices)
pauseBtn.addEventListener("click", () => {
  togglePause();
  pauseBtn.blur();                 // so Space / Enter don't press it again
});

// On-screen arrow buttons (touch devices)
document.querySelectorAll("#pad button").forEach(b => {
  b.addEventListener("click", () => {
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b.dataset.dir];
    setDirection(...d);
  });
});

// Swipe gestures on the canvas
let touchStart = null;
canvas.addEventListener("touchstart", e => {
  const t = e.touches[0]; touchStart = { x: t.clientX, y: t.clientY };
}, { passive: true });
canvas.addEventListener("touchend", e => {
  if (!touchStart) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) {
    if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? 1 : -1, 0);
    else setDirection(0, dy > 0 ? 1 : -1);
  }
  touchStart = null;
});

/* =====================================================================
   6. GAME LOGIC (one "tick" = one move of the snake)
   ===================================================================== */

/** Advance the game by one step: move, check collisions, eat food. */
function step() {
  // apply the next buffered direction, if any
  if (dirQueue.length) dir = dirQueue.shift();

  const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

  // ---- Collision 1: wall ----
  if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) return gameOver();
  // ---- Collision 2: obstacle ----
  if (obstacles.some(o => o.x === head.x && o.y === head.y)) return gameOver();

  const ateFood  = food  && head.x === food.x  && head.y === food.y;
  const ateBonus = bonus && head.x === bonus.x && head.y === bonus.y;

  // ---- Collision 3: own body (the tail tip moves away, so ignore it unless growing) ----
  const body = ateFood || ateBonus ? snake : snake.slice(0, -1);
  if (body.some(s => s.x === head.x && s.y === head.y)) return gameOver();

  snake.unshift(head);               // add new head

  if (ateFood) {
    score += 10 * level;             // higher levels give more points
    eaten++;
    beep(660);
    food = null;
    food = randomFreeCell();
    if (!bonus && Math.random() < BONUS_CHANCE) spawnBonus();
    if (eaten % FOODS_PER_LEVEL === 0) levelUp();
  } else if (ateBonus) {
    score += 50;
    bonus = null;
    beep(880, 0.15, "triangle");
  } else {
    snake.pop();                     // no growth – remove the tail
  }

  // bonus food expires after a few seconds
  if (bonus && gameTime > bonus.expires) bonus = null;

  if (score > highScore) { highScore = score; beatBest = true; saveHighScore(highScore); }
  updateHud();

  // no food on the board: try again, and if there is no room left the player has won
  if (!food) food = randomFreeCell();
  if (!food && !bonus) gameOver(true);
}

/** Place a timed bonus food on the board. */
function spawnBonus() {
  const c = randomFreeCell();
  if (c) bonus = { x: c.x, y: c.y, expires: gameTime + BONUS_LIFETIME };
}

/** Increase level, speed and obstacle count. */
function levelUp() {
  level++;
  beep(990, 0.2, "sawtooth");
  for (let i = 0; i < OBSTACLES_PER_LEVEL && obstacles.length < MAX_OBSTACLES; i++) {
    const c = randomFreeCell(true);
    if (c) obstacles.push(c);
  }
}

/** End the game (won = the board is full) and show the final score. */
function gameOver(won = false) {
  state = "over";
  if (won) beep(1040, 0.45, "triangle"); else beep(140, 0.45, "sawtooth");
  showOverlay(
    won ? "You Win!" : "Game Over",
    `Score <b>${score}</b> &nbsp;·&nbsp; Best <b>${highScore}</b>` + (beatBest ? "<br>New best!" : ""),
    "Play Again"
  );
}

/* =====================================================================
   7. RENDERING  (Garden theme)
   ===================================================================== */

/** Draw a rounded square in grid cell (x, y). */
function drawCell(x, y, color, pad = 1, radius = 5) {
  const px = x * CELL + pad, py = y * CELL + pad, s = CELL - pad * 2;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(px, py, s, s, radius);
  ctx.fill();
}

/** Draw the whole scene. */
function draw() {
  // light / dark green checkerboard "grass"
  for (let i = 0; i < COLS; i++) {
    for (let j = 0; j < ROWS; j++) {
      ctx.fillStyle = (i + j) % 2 ? "#a8d86b" : "#b6e07a";
      ctx.fillRect(i * CELL, j * CELL, CELL, CELL);
    }
  }
  if (!snake) return;
  const half = CELL / 2;

  // obstacles = grey rocks
  obstacles.forEach(o => {
    ctx.fillStyle = "#8d9199";
    ctx.beginPath(); ctx.arc(o.x * CELL + half, o.y * CELL + half, half - 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#b4b8c0";
    ctx.beginPath(); ctx.arc(o.x * CELL + half - 3, o.y * CELL + half - 3, 4, 0, Math.PI * 2); ctx.fill();
  });

  // normal food = red apple with stem and leaf (gently pulsing)
  if (food) {
    const r = half - 3 + Math.sin(performance.now() / 180) * 1.2;
    const cx = food.x * CELL + half, cy = food.y * CELL + half + 1;
    ctx.fillStyle = "#e53e3e";
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#7a4a1d"; ctx.fillRect(cx - 1, cy - r - 3, 2, 5);
    ctx.fillStyle = "#2f6b1e";
    ctx.beginPath(); ctx.ellipse(cx + 5, cy - r - 1, 5, 2.5, -0.5, 0, Math.PI * 2); ctx.fill();
  }

  // bonus food = golden star (blinks when about to expire)
  if (bonus) {
    const left = bonus.expires - gameTime;
    if (left > 1500 || Math.floor(left / 150) % 2 === 0) {
      ctx.fillStyle = "#f6c945";
      ctx.beginPath(); ctx.arc(bonus.x * CELL + half, bonus.y * CELL + half, half - 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#8a5a00";
      ctx.font = "bold 18px Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("\u2605", bonus.x * CELL + half, bonus.y * CELL + half + 1);
    }
  }

  // snake body (blue) and head (darker blue)
  for (let i = snake.length - 1; i >= 0; i--) {
    drawCell(snake[i].x, snake[i].y, i === 0 ? "#1f6f8b" : "#2b8aac", 1, 9);
  }

  // eyes on the head (white with dark pupil, pointing in the moving direction)
  const h = snake[0];
  const ex = h.x * CELL + half, ey = h.y * CELL + half;
  const px = -dir.y * 5, py = dir.x * 5;        // perpendicular offset for the two eyes
  [1, -1].forEach(s => {
    const x = ex + dir.x * 4 + px * s, y = ey + dir.y * 4 + py * s;
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#12313d"; ctx.beginPath(); ctx.arc(x + dir.x * 1.2, y + dir.y * 1.2, 1.7, 0, Math.PI * 2); ctx.fill();
  });
}

/* =====================================================================
   8. MAIN LOOP
   ===================================================================== */

/** requestAnimationFrame loop: moves the snake at a fixed time interval. */
function loop(now) {
  const dt = Math.min(now - lastTime, MAX_FRAME_TIME);
  lastTime = now;
  if (state === "running") {
    accumulator += dt;
    gameTime += dt;
    const delay = currentDelay();
    while (accumulator >= delay && state === "running") {
      accumulator -= delay;
      step();
    }
  }
  draw();
  requestAnimationFrame(loop);
}

/* =====================================================================
   9. START-UP
   ===================================================================== */
highScore = loadHighScore();
setMuted(loadMuted());
resetGame();
state = "ready";
updateHud();
requestAnimationFrame(t => { lastTime = t; loop(t); });
