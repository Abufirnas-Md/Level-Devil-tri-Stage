// ─── Canvas setup ───────────────────────────────────────────────
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const W = 800, H = 500;
canvas.width = W; canvas.height = H;

// ─── State ──────────────────────────────────────────────────────
let state = 'menu'; // menu | playing | dead | win
let deaths = 0, currentLevel = 0;
let gameComplete = false;
let player, traps, platforms, spikes, goalX, goalY;
let camShake = 0, flashRed = 0;
let levelTimer = 0;

// ─── Input ──────────────────────────────────────────────────────
const keys = {};
document.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  if ((e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') && state === 'playing') {
    tryJump();
  }
});
document.addEventListener('keyup', e => { keys[e.code] = false; });

// ─── Player ──────────────────────────────────────────────────────
function makePlayer(x, y) {
  return { x, y, w: 28, h: 28, vx: 0, vy: 0, onGround: false, jumpsLeft: 1, dead: false, facing: 1, walkAnim: 0 };
}

function tryJump() {
  if (player && !player.dead && player.jumpsLeft > 0) {
    player.vy = -11.5;
    player.jumpsLeft--;
  }
}

// ─── Level definitions ───────────────────────────────────────────
// Each level: { platforms, spikes, traps, goal, playerStart }
// Traps: { type, ...params }
// Types: dropFloor, riseSpike, closeWall, fallingBlock, shootSpike, vanishPlat, swingBlade

function buildLevel(idx) {
  levelTimer = 0;
  traps = [];
  spikes = [];
  platforms = [];
  const defs = LEVELS[idx];
  goalX = defs.goal[0]; goalY = defs.goal[1];
  player = makePlayer(defs.start[0], defs.start[1]);
  // Static platforms
  for (const p of defs.platforms) platforms.push({ ...p, origY: p.y, origX: p.x });
  // Static spikes
  for (const s of (defs.spikes||[])) spikes.push(s);
  // Traps (dynamic)
  for (const t of (defs.traps||[])) traps.push({ ...t, timer: 0, triggered: false, done: false });
}

// ─── LEVELS ──────────────────────────────────────────────────────
const LEVELS = [
  // ── Level 1: Floor drops ─────────────────────────────────────
  {
    start: [60, 380],
    goal: [740, 390],
    platforms: [
      {x:0,   y:440, w:800, h:20, color:'#cc2200'}, // main floor — will drop in segments
      {x:0,   y:0,   w:20,  h:500,color:'#881100'}, // left wall
      {x:780, y:0,   w:20,  h:500,color:'#881100'}, // right wall
      {x:0,   y:0,   w:800, h:20, color:'#881100'}, // ceiling
      // some stepping platforms
      {x:200, y:340, w:120, h:18, color:'#aa1a00'},
      {x:380, y:280, w:100, h:18, color:'#aa1a00'},
      {x:530, y:340, w:120, h:18, color:'#aa1a00'},
    ],
    spikes: [
      // bottom pit spikes (revealed when floor drops)
      ...[...Array(16)].map((_,i)=>({x:100+i*40, y:486, w:30, h:14, dir:'up', hidden:true, group:'floor1'})),
    ],
    traps: [
      // Floor segment drops after 1.5s
      { type:'dropFloor', delay:1.5, platIdx:0, segX:80, segW:640, speed:120, label:'⚠ FLOOR', warnAt:0.8 },
      // Spikes reveal
      { type:'revealSpikes', delay:1.5, group:'floor1' },
      // Ceiling spike that shoots down at 3s
      { type:'fallingSpike', delay:3.0, x:200, w:20, startY:20 },
      { type:'fallingSpike', delay:3.4, x:390, w:20, startY:20 },
      { type:'fallingSpike', delay:3.8, x:540, w:20, startY:20 },
    ],
  },
  // ── Level 2: Closing walls + spikes ──────────────────────────
  {
    start: [60, 380],
    goal: [740, 80],
    platforms: [
      {x:0,   y:440, w:800, h:20, color:'#003344'},
      {x:0,   y:0,   w:20,  h:500,color:'#002233'},
      {x:780, y:0,   w:20,  h:500,color:'#002233'},
      {x:0,   y:0,   w:800, h:20, color:'#002233'},
      // Platforms to reach top
      {x:100, y:360, w:80,  h:16, color:'#004466'},
      {x:240, y:290, w:80,  h:16, color:'#004466'},
      {x:380, y:220, w:80,  h:16, color:'#004466'},
      {x:520, y:150, w:80,  h:16, color:'#004466'},
      {x:660, y:100, w:120, h:16, color:'#004466'},
      // Moving platform
      {x:150, y:180, w:80,  h:16, color:'#005577', moveX:true, moveRange:200, moveSpeed:1.2},
    ],
    spikes: [
      {x:20,  y:430, w:20, h:10, dir:'up'},
      {x:780-20, y:430, w:20, h:10, dir:'up'},
      // Spikes on moving platform edges
    ],
    traps: [
      // Left wall creeps right
      { type:'closeWall', delay:2.0, side:'left',  speed:28, maxDist:120 },
      // Right wall creeps left at 4s
      { type:'closeWall', delay:4.0, side:'right', speed:28, maxDist:120 },
      // Spike row shoots from left wall at 5s
      { type:'shootSpike', delay:5.0, fromSide:'left', y:360, count:3, interval:0.6 },
      { type:'shootSpike', delay:6.0, fromSide:'right', y:290, count:3, interval:0.6 },
    ],
  },
  // ── Level 3: Chaos — vanishing platforms + everything ────────
  {
    start: [60, 400],
    goal: [720, 60],
    platforms: [
      {x:0,   y:460, w:800, h:20, color:'#220033'},
      {x:0,   y:0,   w:20,  h:500,color:'#180022'},
      {x:780, y:0,   w:20,  h:500,color:'#180022'},
      {x:0,   y:0,   w:800, h:20, color:'#180022'},
      // Vanishing platforms
      {x:80,  y:390, w:90,  h:16, color:'#7700aa', vanish:true, vanishDelay:2.2, id:'v1'},
      {x:230, y:330, w:90,  h:16, color:'#7700aa', vanish:true, vanishDelay:3.0, id:'v2'},
      {x:380, y:260, w:90,  h:16, color:'#7700aa', vanish:true, vanishDelay:3.8, id:'v3'},
      {x:530, y:190, w:90,  h:16, color:'#7700aa', vanish:true, vanishDelay:4.6, id:'v4'},
      {x:660, y:120, w:120, h:16, color:'#7700aa', vanish:true, vanishDelay:5.5, id:'v5'},
      // Safe platforms
      {x:340, y:460, w:80, h:16, color:'#440066'},
      // Rotating blade platform
      {x:120, y:200, w:80, h:16, color:'#550088', moveX:true, moveRange:160, moveSpeed:1.8},
    ],
    spikes:[
      // Floor spikes
      ...[...Array(14)].map((_,i)=>({x:60+i*50, y:470, w:36, h:12, dir:'up'})),
      // Ceiling spikes
      ...[...Array(6)].map((_,i)=>({x:100+i*100, y:20, w:36, h:14, dir:'down'})),
    ],
    traps:[
      { type:'dropFloor', delay:1.0, platIdx:0, segX:0, segW:800, speed:200, warnAt:0.5 },
      { type:'fallingSpike', delay:2.5, x:160, w:24, startY:20 },
      { type:'fallingSpike', delay:3.2, x:310, w:24, startY:20 },
      { type:'fallingSpike', delay:4.0, x:460, w:24, startY:20 },
      { type:'fallingSpike', delay:4.8, x:610, w:24, startY:20 },
      { type:'closeWall', delay:5.0, side:'left',  speed:22, maxDist:80 },
      { type:'closeWall', delay:5.0, side:'right', speed:22, maxDist:80 },
      { type:'vanishAll',  delay:2.2 },
    ],
  },
];

// ─── Trap runtime state ──────────────────────────────────────────
let wallOffsets = { left: 0, right: 0 };
let fallingSpikes = []; // {x, y, w, vy, active}
let shotSpikes = [];    // {x, y, vx, active}
let vanishTimers = {};  // platId -> timer
let droppedSegs = [];   // {x,y,w,h,vy}
let warnFlash = {};

// ─── Start level ────────────────────────────────────────────────
function startLevel(idx) {
  wallOffsets = { left: 0, right: 0 };
  fallingSpikes = [];
  shotSpikes = [];
  vanishTimers = {};
  droppedSegs = [];
  warnFlash = {};
  buildLevel(idx);
}

// ─── Death / respawn ────────────────────────────────────────────
function killPlayer() {
  if (player.dead) return;
  player.dead = true;
  deaths++;
  camShake = 18;
  flashRed = 1.0;
  document.getElementById('death-ui').textContent = `💀 ${deaths}`;
  setTimeout(() => {
    startLevel(currentLevel);
  }, 700);
}

// ─── Win ─────────────────────────────────────────────────────────
function winLevel() {
  if (currentLevel < LEVELS.length - 1) {
    currentLevel++;
    state = 'win';
    showOverlay(`LEVEL ${currentLevel} CLEAR!`, 'The devil isn\'t done.', 'NEXT LEVEL');
  } else {
    gameComplete = true;
    state = 'win';
    showOverlay('YOU ESCAPED!', `Deaths: ${deaths} — The devil weeps.`, 'PLAY AGAIN');
  }
}

// ─── Overlay ─────────────────────────────────────────────────────
function showOverlay(title, sub, btn) {
  document.getElementById('overlay-title').textContent = title;
  document.getElementById('overlay-sub').textContent = sub;
  document.getElementById('overlay-deaths').textContent = deaths > 0 ? `💀 ${deaths} deaths` : '';
  document.getElementById('play-btn').textContent = btn;
  const ov = document.getElementById('overlay');
  ov.style.display = 'flex';
  ov.style.opacity = '1';
}
function hideOverlay() {
  const ov = document.getElementById('overlay');
  ov.style.opacity = '0';
  setTimeout(()=>{ ov.style.display='none'; }, 400);
}

document.getElementById('play-btn').addEventListener('click', () => {
  if (state === 'menu' || gameComplete) {
    deaths = 0; currentLevel = 0; gameComplete = false;
    document.getElementById('death-ui').textContent = '💀 0';
  } else if (state === 'win') {
    if (currentLevel >= LEVELS.length) { deaths=0; currentLevel=0; }
  }
  startLevel(currentLevel);
  state = 'playing';
  document.getElementById('level-ui').textContent = `LEVEL ${currentLevel+1}`;
  hideOverlay();
});

// ─── AABB collision ──────────────────────────────────────────────
function rectsOverlap(ax,ay,aw,ah, bx,by,bw,bh){
  return ax<bx+bw && ax+aw>bx && ay<by+bh && ay+ah>by;
}

// ─── Physics update ──────────────────────────────────────────────
const GRAV = 0.55, MOVE_SPD = 3.8, FRICTION = 0.82;

function update(dt) {
  if (state !== 'playing' || !player) return;
  levelTimer += dt;

  // ── Traps ──
  for (const trap of traps) {
    trap.timer += dt;
    if (trap.done) continue;

    if (trap.type === 'dropFloor') {
      if (!trap.triggered && trap.warnAt && trap.timer >= trap.delay - (1-trap.warnAt)) {
        warnFlash['floor'+trap.platIdx] = 1.0;
      }
      if (!trap.triggered && trap.timer >= trap.delay) {
        trap.triggered = true;
        // split the platform
        const p = platforms[trap.platIdx];
        if (p) {
          // left stub
          if (trap.segX > p.x) {
            platforms.push({ x:p.x, y:p.y, w:trap.segX - p.x, h:p.h, color:p.color, origY:p.y, origX:p.x });
          }
          // right stub
          const segEnd = trap.segX + trap.segW;
          if (segEnd < p.x + p.w) {
            platforms.push({ x:segEnd, y:p.y, w:(p.x+p.w)-segEnd, h:p.h, color:p.color, origY:p.y, origX:p.x });
          }
          // falling segment
          droppedSegs.push({ x:trap.segX, y:p.y, w:trap.segW, h:p.h, vy:1, color:p.color });
          p.w = 0; // hide original
        }
        trap.done = true;
      }
    }

    if (trap.type === 'revealSpikes') {
      if (!trap.triggered && trap.timer >= trap.delay) {
        trap.triggered = true;
        for (const s of spikes) if (s.group === trap.group) s.hidden = false;
        trap.done = true;
      }
    }

    if (trap.type === 'fallingSpike') {
      if (!trap.triggered && trap.timer >= trap.delay) {
        trap.triggered = true;
        fallingSpikes.push({ x: trap.x - trap.w/2, y: trap.startY || 20, w: trap.w, h: 28, vy: 1.5, active: true });
        trap.done = true;
      }
    }

    if (trap.type === 'closeWall') {
      if (!trap.triggered && trap.timer >= trap.delay) trap.triggered = true;
      if (trap.triggered) {
        const key = trap.side;
        wallOffsets[key] = Math.min(trap.maxDist, wallOffsets[key] + trap.speed * dt);
      }
    }

    if (trap.type === 'shootSpike') {
      if (!trap.triggered && trap.timer >= trap.delay) trap.triggered = true;
      if (trap.triggered && !trap.done) {
        trap._shotCount = trap._shotCount || 0;
        trap._nextShot = trap._nextShot || 0;
        trap._nextShot -= dt;
        if (trap._nextShot <= 0 && trap._shotCount < trap.count) {
          trap._nextShot = trap.interval;
          trap._shotCount++;
          const vx = trap.fromSide === 'left' ? 5 : -5;
          const sx = trap.fromSide === 'left' ? 20 + wallOffsets.left : W - 20 - wallOffsets.right;
          shotSpikes.push({ x: sx, y: trap.y, w: 16, h: 16, vx, active: true });
          if (trap._shotCount >= trap.count) trap.done = true;
        }
      }
    }

    if (trap.type === 'vanishAll') {
      if (!trap.triggered && trap.timer >= trap.delay) {
        trap.triggered = true;
        for (const p of platforms) {
          if (p.vanish && !vanishTimers[p.id]) {
            vanishTimers[p.id] = { timer: 0, delay: p.vanishDelay - trap.delay, gone: false };
          }
        }
        trap.done = true;
      }
    }
  }

  // Vanish timers
  for (const [id, vt] of Object.entries(vanishTimers)) {
    if (!vt.gone) {
      vt.timer += dt;
      if (vt.timer >= vt.delay) vt.gone = true;
    }
  }

  // Moving platforms
  for (const p of platforms) {
    if (p.moveX) {
      p._t = (p._t || 0) + dt;
      p.x = p.origX + Math.sin(p._t * p.moveSpeed) * p.moveRange * 0.5;
    }
  }

  // Dropped segments fall
  for (const seg of droppedSegs) {
    seg.vy += GRAV * 0.5;
    seg.y += seg.vy;
  }

  // Falling spikes
  for (const fs of fallingSpikes) {
    if (!fs.active) continue;
    fs.vy += 0.4;
    fs.y += fs.vy;
    if (fs.y > H + 40) fs.active = false;
    // Stop on platform
    for (const p of platforms) {
      if (p.w <= 0) continue;
      if (rectsOverlap(fs.x, fs.y, fs.w, fs.h, p.x, p.y, p.w, p.h)) {
        fs.y = p.y - fs.h;
        fs.vy = 0;
        fs.stuck = true;
      }
    }
  }

  // Shot spikes move
  for (const ss of shotSpikes) {
    if (!ss.active) continue;
    ss.x += ss.vx;
    if (ss.x < 0 || ss.x > W) ss.active = false;
    if (rectsOverlap(ss.x, ss.y, ss.w, ss.h, player.x, player.y, player.w, player.h)) killPlayer();
  }

  // ── Player movement ──
  if (!player.dead) {
    const left  = keys['ArrowLeft']  || keys['KeyA'];
    const right = keys['ArrowRight'] || keys['KeyD'];
    if (left)  { player.vx -= 1.2; player.facing = -1; }
    if (right) { player.vx += 1.2; player.facing =  1; }
    player.vx *= FRICTION;
    player.vx = Math.max(-MOVE_SPD, Math.min(MOVE_SPD, player.vx));
    player.vy += GRAV;

    // Jump hold slightly
    if ((keys['ArrowUp'] || keys['KeyW'] || keys['Space']) && player.vy < 0) {
      player.vy -= 0.35;
    }

    // Move
    player.x += player.vx;
    player.y += player.vy;
    player.onGround = false;

    // Walk anim
    if (Math.abs(player.vx) > 0.2) player.walkAnim += dt * 8;

    // Platform collision
    for (const p of platforms) {
      if (p.w <= 0) continue;
      if (vanishTimers[p.id]?.gone) continue;
      if (!rectsOverlap(player.x, player.y, player.w, player.h, p.x, p.y, p.w, p.h)) continue;

      const overlapLeft   = (player.x + player.w) - p.x;
      const overlapRight  = (p.x + p.w) - player.x;
      const overlapTop    = (player.y + player.h) - p.y;
      const overlapBottom = (p.y + p.h) - player.y;
      const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

      if (minOverlap === overlapTop && player.vy >= 0) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.onGround = true;
        player.jumpsLeft = 1;
      } else if (minOverlap === overlapBottom && player.vy < 0) {
        player.y = p.y + p.h;
        player.vy = 0;
      } else if (minOverlap === overlapLeft) {
        player.x = p.x - player.w;
        player.vx = 0;
      } else if (minOverlap === overlapRight) {
        player.x = p.x + p.w;
        player.vx = 0;
      }
    }

    // Wall offsets
    const leftWall = wallOffsets.left + 20;
    const rightWall = W - wallOffsets.right - 20;
    if (player.x < leftWall) { player.x = leftWall; player.vx = 0; }
    if (player.x + player.w > rightWall) { player.x = rightWall - player.w; player.vx = 0; }
    if (player.y < 20) { player.y = 20; player.vy = 0; }

    // Spike collision (static)
    for (const s of spikes) {
      if (s.hidden) continue;
      const sh = s.h, sx = s.x, sy = s.dir==='up' ? s.y - sh : s.y;
      if (rectsOverlap(player.x+3, player.y+3, player.w-6, player.h-6, sx, sy, s.w, sh)) killPlayer();
    }

    // Falling spike collision
    for (const fs of fallingSpikes) {
      if (!fs.active) continue;
      if (rectsOverlap(player.x+2, player.y+2, player.w-4, player.h-4, fs.x, fs.y, fs.w, fs.h)) killPlayer();
    }

    // Dropped segment — deadly if hits player from above
    for (const seg of droppedSegs) {
      if (rectsOverlap(player.x, player.y, player.w, player.h, seg.x, seg.y, seg.w, seg.h)) killPlayer();
    }

    // Wall collision with offsets
    if (wallOffsets.left > 0) {
      const lw = { x:0, y:0, w:20+wallOffsets.left, h:H };
      if (rectsOverlap(player.x, player.y, player.w, player.h, lw.x, lw.y, lw.w, lw.h)) killPlayer();
    }
    if (wallOffsets.right > 0) {
      const rw = { x: W-20-wallOffsets.right, y:0, w:20+wallOffsets.right, h:H };
      if (rectsOverlap(player.x, player.y, player.w, player.h, rw.x, rw.y, rw.w, rw.h)) killPlayer();
    }

    // Fall into void
    if (player.y > H + 50) killPlayer();

    // Goal check
    if (rectsOverlap(player.x, player.y, player.w, player.h, goalX, goalY, 36, 36)) {
      winLevel();
      state = 'win';
    }
  }

  // Warn flash fade
  for (const k of Object.keys(warnFlash)) warnFlash[k] = Math.max(0, warnFlash[k] - dt * 1.2);

  // Effects
  if (camShake > 0) camShake -= dt * 30;
  if (flashRed > 0) flashRed -= dt * 2.5;
}

// ─── Draw helpers ────────────────────────────────────────────────
function drawSpike(x, y, w, dir) {
  // dir: 'up' or 'down'
  const h = 14;
  const count = Math.max(1, Math.floor(w / 18));
  const sw = w / count;
  for (let i = 0; i < count; i++) {
    ctx.beginPath();
    const bx = x + i * sw;
    if (dir === 'up') {
      ctx.moveTo(bx, y);
      ctx.lineTo(bx + sw/2, y - h);
      ctx.lineTo(bx + sw, y);
    } else {
      ctx.moveTo(bx, y + h);
      ctx.lineTo(bx + sw/2, y);
      ctx.lineTo(bx + sw, y + h);
    }
    ctx.closePath();
    ctx.fillStyle = '#ff6600';
    ctx.fill();
    ctx.strokeStyle = '#ffaa00';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawPlayer(p) {
  if (p.dead) return;
  const { x, y, w, h, facing, walkAnim } = p;
  const cx = x + w/2, cy = y + h/2;

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, y+h+2, w/2, 4, 0, 0, Math.PI*2);
  ctx.fill();

  // Body
  ctx.fillStyle = '#f5c518';
  ctx.fillRect(x, y, w, h);

  // Eyes
  const eyeDir = facing > 0 ? 1 : -1;
  ctx.fillStyle = '#1a0000';
  ctx.fillRect(cx + eyeDir*4 - 3, y+7, 6, 7);
  ctx.fillRect(cx + eyeDir*4 - 2, y+8, 2, 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(cx + eyeDir*4 - 1, y+8, 2, 2);

  // Worried mouth (gets more worried on higher levels)
  ctx.strokeStyle = '#1a0000';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const mWorry = Math.min(1, currentLevel * 0.5);
  ctx.arc(cx, y + h - 6, 6, 0.2 + mWorry*0.4, Math.PI - 0.2 - mWorry*0.4);
  ctx.stroke();

  // Legs
  const legSwing = Math.sin(walkAnim) * 5;
  ctx.fillStyle = '#d4a900';
  ctx.fillRect(x+4, y+h, 8, 6 + legSwing);
  ctx.fillRect(x+w-12, y+h, 8, 6 - legSwing);
}

function drawGoal(gx, gy) {
  const pulse = 0.6 + 0.4 * Math.sin(Date.now()/300);
  // Glowing door
  ctx.save();
  ctx.shadowColor = '#00ff88';
  ctx.shadowBlur = 20 * pulse;
  ctx.fillStyle = `rgba(0,255,136,${0.15*pulse})`;
  ctx.fillRect(gx-8, gy-8, 52, 52);
  ctx.strokeStyle = `rgba(0,255,136,${pulse})`;
  ctx.lineWidth = 3;
  ctx.strokeRect(gx, gy, 36, 36);
  ctx.fillStyle = `rgba(0,255,136,${0.7*pulse})`;
  // Arrow
  ctx.beginPath();
  ctx.moveTo(gx+18, gy+8);
  ctx.lineTo(gx+28, gy+18);
  ctx.lineTo(gx+18, gy+28);
  ctx.moveTo(gx+8, gy+18);
  ctx.lineTo(gx+28, gy+18);
  ctx.strokeStyle = `rgba(0,255,136,${pulse})`;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

// ─── Render ──────────────────────────────────────────────────────
function drawBg() {
  // Background
  const bg = ctx.createLinearGradient(0,0,0,H);
  const cols = [
    ['#1a0000','#300005'],
    ['#000a1a','#001530'],
    ['#0d0020','#1a003a'],
  ];
  const c = cols[currentLevel % cols.length];
  bg.addColorStop(0, c[0]);
  bg.addColorStop(1, c[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0,0,W,H);

  // Grid lines
  ctx.strokeStyle = 'rgba(255,0,0,0.04)';
  ctx.lineWidth = 1;
  for (let x=0;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
  for (let y=0;y<H;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
}

function render() {
  ctx.save();

  // Camera shake
  if (camShake > 0) {
    ctx.translate((Math.random()-0.5)*camShake, (Math.random()-0.5)*camShake);
  }

  drawBg();

  if (state !== 'menu') {
    // Dropped segments
    for (const seg of droppedSegs) {
      ctx.fillStyle = seg.color;
      ctx.fillRect(seg.x, seg.y, seg.w, seg.h);
    }

    // Platforms
    for (const p of platforms) {
      if (p.w <= 0) continue;
      const vt = vanishTimers[p.id];
      if (vt?.gone) continue;
      let alpha = 1;
      if (vt) {
        const fadeStart = Math.max(0, vt.delay - 0.6);
        if (vt.timer > fadeStart) alpha = 1 - (vt.timer - fadeStart)/0.6;
      }
      // Warn flash
      const wk = 'floor'+platforms.indexOf(p);
      if (warnFlash[wk]) {
        ctx.fillStyle = `rgba(255,100,0,${warnFlash[wk]*0.6})`;
        ctx.fillRect(p.x, p.y, p.w, p.h);
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      // Platform gradient
      const pg = ctx.createLinearGradient(p.x, p.y, p.x, p.y+p.h);
      pg.addColorStop(0, lighten(p.color, 30));
      pg.addColorStop(1, p.color);
      ctx.fillStyle = pg;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      // Top highlight
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(p.x, p.y, p.w, 3);
      if (vt && vt.timer > Math.max(0, vt.delay-0.6)) {
        ctx.strokeStyle = 'rgba(255,50,50,0.8)';
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, p.w, p.h);
      }
      ctx.restore();
    }

    // Closing walls (draw over normal walls)
    const wallColors = ['#881100','#003344','#180022'];
    const wc = wallColors[currentLevel % wallColors.length];
    if (wallOffsets.left > 0) {
      const pg = ctx.createLinearGradient(0,0,20+wallOffsets.left,0);
      pg.addColorStop(0, wc);
      pg.addColorStop(1, lighten(wc, 20));
      ctx.fillStyle = pg;
      ctx.fillRect(0, 0, 20+wallOffsets.left, H);
      // Spikes on moving wall face
      for (let sy=30; sy<H-30; sy+=40) {
        drawSpike(20+wallOffsets.left-4, sy, 20, 'right');
      }
    }
    if (wallOffsets.right > 0) {
      const pg = ctx.createLinearGradient(W,0,W-20-wallOffsets.right,0);
      pg.addColorStop(0, wc);
      pg.addColorStop(1, lighten(wc, 20));
      ctx.fillStyle = pg;
      ctx.fillRect(W-20-wallOffsets.right, 0, 20+wallOffsets.right, H);
      for (let sy=30; sy<H-30; sy+=40) {
        drawSpike(W-20-wallOffsets.right, sy, 20, 'left');
      }
    }

    // Static spikes
    for (const s of spikes) {
      if (s.hidden) continue;
      const sy = s.dir === 'up' ? s.y : s.y;
      drawSpike(s.x, s.y, s.w, s.dir);
    }

    // Falling spikes
    for (const fs of fallingSpikes) {
      if (!fs.active) continue;
      // Shaft
      ctx.fillStyle = '#cc4400';
      ctx.fillRect(fs.x+4, fs.y, fs.w-8, fs.h-8);
      // Point
      ctx.beginPath();
      ctx.moveTo(fs.x+2, fs.y+fs.h-8);
      ctx.lineTo(fs.x+fs.w/2, fs.y+fs.h+4);
      ctx.lineTo(fs.x+fs.w-2, fs.y+fs.h-8);
      ctx.closePath();
      ctx.fillStyle = '#ff6600';
      ctx.fill();
      // Glow
      ctx.save();
      ctx.shadowColor='#ff4400';
      ctx.shadowBlur=10;
      ctx.stroke();
      ctx.restore();
    }

    // Shot spikes (horizontal)
    for (const ss of shotSpikes) {
      if (!ss.active) continue;
      ctx.fillStyle = '#ff4400';
      ctx.save();
      ctx.translate(ss.x+ss.w/2, ss.y+ss.h/2);
      ctx.rotate(ss.vx > 0 ? 0 : Math.PI);
      ctx.beginPath();
      ctx.moveTo(-ss.w/2, -ss.h/3);
      ctx.lineTo(ss.w/2, 0);
      ctx.lineTo(-ss.w/2, ss.h/3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Goal
    drawGoal(goalX, goalY);

    // Player
    if (player) drawPlayer(player);
  }

  // Red flash on death
  if (flashRed > 0) {
    ctx.fillStyle = `rgba(200,0,0,${flashRed * 0.35})`;
    ctx.fillRect(0,0,W,H);
  }

  ctx.restore();
}

// ─── Utility ─────────────────────────────────────────────────────
function lighten(hex, amt) {
  // Simple hex lightener
  const n = parseInt(hex.replace('#',''),16);
  const r = Math.min(255,((n>>16)&0xff)+amt);
  const g = Math.min(255,((n>>8)&0xff)+amt);
  const b = Math.min(255,(n&0xff)+amt);
  return `rgb(${r},${g},${b})`;
}

// Spike dir fix: left/right
function drawSpike(x, y, w, dir) {
  if (dir === 'up' || dir === 'down') {
    const h = 14;
    const count = Math.max(1, Math.floor(w / 18));
    const sw = w / count;
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      const bx = x + i * sw;
      if (dir === 'up') {
        ctx.moveTo(bx, y); ctx.lineTo(bx + sw/2, y - h); ctx.lineTo(bx + sw, y);
      } else {
        ctx.moveTo(bx, y); ctx.lineTo(bx + sw/2, y + h); ctx.lineTo(bx + sw, y);
      }
      ctx.closePath();
      ctx.fillStyle = '#ff6600';
      ctx.fill();
      ctx.strokeStyle = '#ffaa00';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  } else {
    // horizontal spikes on walls
    const h = 14;
    ctx.beginPath();
    if (dir === 'right') {
      ctx.moveTo(x, y); ctx.lineTo(x+h, y+7); ctx.lineTo(x, y+14);
    } else {
      ctx.moveTo(x+h, y); ctx.lineTo(x, y+7); ctx.lineTo(x+h, y+14);
    }
    ctx.closePath();
    ctx.fillStyle = '#ff6600';
    ctx.fill();
  }
}

// ─── Loop ────────────────────────────────────────────────────────
let last = 0;
function loop(ts) {
  const dt = Math.min((ts - last) / 1000, 0.05);
  last = ts;
  update(dt);
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(ts => { last = ts; loop(ts); });
