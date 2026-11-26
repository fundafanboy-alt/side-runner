// ---------- Setup ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayText = document.getElementById('overlay-text');

const VIEW_W = canvas.width;
const VIEW_H = canvas.height;
const LEVEL_W = 3200;
const GRAVITY = 0.6;
const MAX_FALL = 14;
const MOVE_SPEED = 4.5;
const JUMP_VEL = -12;

// ---------- Level data ----------
const PLATFORMS = [
  { x: 0,    y: 440, w: 700, h: 100 },
  { x: 760,  y: 360, w: 200, h: 180 },
  { x: 1020, y: 320, w: 160, h: 20 },
  { x: 1240, y: 440, w: 500, h: 100 },
  { x: 1800, y: 360, w: 220, h: 20 },
  { x: 2080, y: 440, w: 400, h: 100 },
  { x: 2540, y: 340, w: 180, h: 20 },
  { x: 2780, y: 440, w: 420, h: 100 },
];

const GOAL = { x: LEVEL_W - 120, y: 280, h: 160 };

// Enemies stand on a surface at surfaceY and patrol between minX and maxX
function makeEnemy(x, surfaceY, minX, maxX) {
  return { x, y: surfaceY - 32, w: 32, h: 32, minX, maxX, dir: 1, speed: 1.5, alive: true };
}

function makeEnemies() {
  return [
    makeEnemy(480, 440, 60, 650),
    makeEnemy(1360, 440, 1240, 1700),
    makeEnemy(1880, 360, 1800, 2000),
    makeEnemy(2220, 440, 2080, 2460),
    makeEnemy(2900, 440, 2780, 3168),
  ];
}

function makeCoins() {
  const spots = [
    [300, 400], [420, 400], [560, 400], [820, 320], [1100, 280],
    [1320, 400], [1440, 400], [1560, 400], [1890, 320], [2150, 400],
    [2620, 300], [2850, 400], [3000, 400],
  ];
  return spots.map(([x, y]) => ({ x, y, r: 10, taken: false }));
}

function makePlayer() {
  return { x: 60, y: 400, w: 30, h: 40, vx: 0, vy: 0, onGround: false, face: 1 };
}

// ---------- State ----------
const keys = {};
let state = 'playing'; // 'playing' | 'won' | 'lost'
let player, coins, enemies, score, lives, cameraX;

function reset() {
  state = 'playing';
  score = 0;
  lives = 3;
  player = makePlayer();
  coins = makeCoins();
  enemies = makeEnemies();
  cameraX = 0;
  hideOverlay();
}

function loseLife() {
  lives--;
  if (lives <= 0) {
    state = 'lost';
    showOverlay('Game over', `You scored ${score} points. Press R or click to try again.`);
  } else {
    player = makePlayer();
  }
}

function winGame() {
  state = 'won';
  showOverlay('You made it!', `Final score: ${score}. Press R or click to play again.`);
}

function showOverlay(title, text) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlay.classList.remove('hidden');
}

function hideOverlay() {
  overlay.classList.add('hidden');
}

// ---------- Helpers ----------
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const overlaps = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// ---------- Update ----------
function update() {
  if (state !== 'playing') return;

  const left = keys['ArrowLeft'] || keys['KeyA'];
  const right = keys['ArrowRight'] || keys['KeyD'];
  const jump = keys['ArrowUp'] || keys['KeyW'] || keys['Space'];

  // Horizontal input
  player.vx = ((right ? 1 : 0) - (left ? 1 : 0)) * MOVE_SPEED;
  if (player.vx !== 0) player.face = Math.sign(player.vx);

  // Jump (only from the ground)
  if (jump && player.onGround) {
    player.vy = JUMP_VEL;
    player.onGround = false;
  }

  // Gravity
  player.vy = Math.min(player.vy + GRAVITY, MAX_FALL);

  // Remember where the player's feet were before moving (used for stomp detection)
  const prevBottom = player.y + player.h;

  // Move horizontally, then resolve wall collisions
  player.x = clamp(player.x + player.vx, 0, LEVEL_W - player.w);
  for (const p of PLATFORMS) {
    if (overlaps(player, p)) {
      if (player.vx > 0) player.x = p.x - player.w;
      else if (player.vx < 0) player.x = p.x + p.w;
    }
  }

  // Move vertically, then resolve floor/ceiling collisions
  player.y += player.vy;
  player.onGround = false;
  for (const p of PLATFORMS) {
    if (overlaps(player, p)) {
      if (player.vy > 0) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.onGround = true;
      } else if (player.vy < 0) {
        player.y = p.y + p.h;
        player.vy = 0;
      }
    }
  }

  // Fell into a pit
  if (player.y > VIEW_H + 60) {
    loseLife();
    return;
  }

  // Coins
  for (const c of coins) {
    if (c.taken) continue;
    if (
      c.x > player.x - c.r && c.x < player.x + player.w + c.r &&
      c.y > player.y - c.r && c.y < player.y + player.h + c.r
    ) {
      c.taken = true;
      score += 10;
    }
  }

  // Enemies
  for (const e of enemies) {
    if (!e.alive) continue;

    e.x += e.dir * e.speed;
    if (e.x < e.minX || e.x > e.maxX) {
      e.dir *= -1;
      e.x = clamp(e.x, e.minX, e.maxX);
    }

    if (overlaps(player, e)) {
      const stomping = player.vy > 0 && prevBottom <= e.y + 8;
      if (stomping) {
        e.alive = false;
        player.vy = -8; // bounce
        score += 50;
      } else {
        loseLife();
        return;
      }
    }
  }

  // Reached the flag
  if (player.x + player.w >= GOAL.x) {
    winGame();
    return;
  }

  // Camera follows the player
  cameraX = clamp(player.x + player.w / 2 - VIEW_W / 2, 0, LEVEL_W - VIEW_W);

  scoreEl.textContent = score;
  livesEl.textContent = lives;
}

// ---------- Draw ----------
function draw() {
  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#7ec8ff');
  sky.addColorStop(1, '#d6f1ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Distant hills (parallax: move slower than the camera)
  ctx.fillStyle = '#9ad8a0';
  for (let i = 0; i < 12; i++) {
    const hx = i * 400 - cameraX * 0.3;
    ctx.beginPath();
    ctx.arc(hx + 200, VIEW_H, 160, Math.PI, 0);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(-cameraX, 0);

  // Platforms
  for (const p of PLATFORMS) {
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = '#4caf50';
    ctx.fillRect(p.x, p.y, p.w, 10);
  }

  // Coins
  for (const c of coins) {
    if (c.taken) continue;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    ctx.strokeStyle = '#c99700';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Enemies
  for (const e of enemies) {
    if (!e.alive) continue;
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(e.x, e.y, e.w, e.h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(e.x + 6, e.y + 8, 6, 6);
    ctx.fillRect(e.x + 20, e.y + 8, 6, 6);
  }

  // Goal flag
  ctx.fillStyle = '#555';
  ctx.fillRect(GOAL.x, GOAL.y, 8, GOAL.h);
  ctx.fillStyle = '#ff4d6d';
  ctx.beginPath();
  ctx.moveTo(GOAL.x + 8, GOAL.y);
  ctx.lineTo(GOAL.x + 50, GOAL.y + 20);
  ctx.lineTo(GOAL.x + 8, GOAL.y + 40);
  ctx.closePath();
  ctx.fill();

  // Player
  ctx.fillStyle = '#2d7ff9';
  ctx.fillRect(player.x, player.y, player.w, player.h);
  ctx.fillStyle = '#fff';
  const eyeX = player.face > 0 ? player.x + 18 : player.x + 6;
  ctx.fillRect(eyeX, player.y + 10, 6, 6);

  ctx.restore();
}

// ---------- Loop & input ----------
function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  keys[e.code] = true;
  if ((e.code === 'KeyR' || e.code === 'Enter') && state !== 'playing') {
    reset();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

// Clear held keys if the window loses focus, so the player doesn't get stuck running
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
});

overlay.addEventListener('click', () => {
  if (state !== 'playing') reset();
});

reset();
requestAnimationFrame(loop);
