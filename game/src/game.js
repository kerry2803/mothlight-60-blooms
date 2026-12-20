// MOTHLIGHT — pollinate 60 night blooms across 5 nights before the
// lanterns burn your wings. You are the moth: load pollen at an open bloom,
// reach the next before it closes to grow the chain, and fight the gravity
// of lantern light, which pulls you in and scorches wings up close.
// Blooms open low in the meadow, mid in the hedgerow and high in the tree
// canopy, never twice at the same tier: altitude is a decision every leg,
// and the touch window (7 m across, 3.2 m of altitude) enforces it.
import { makeNight, NIGHTS, TOTAL_BLOOMS, STRIP, TOUCH } from './world.js';
import { draw } from './render.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SEED = parseInt(params.get('seed') || '7', 10);
const SHOT = params.get('shot');
const AUTOTEST = params.get('autotest') === '1';

function newState(seed) {
  return {
    seed, phase: 'title', nightIndex: 0, night: null, target: null,
    moth: { x: 0, y: 15, z: -280, heading: 0, bank: 0, speed: 15, vx: 0, vz: 15, vy: 0, cruise: 16 },
    pollen: false, chain: 0, bestChain: 0, score: 0,
    totalDone: 0, nightDone: 0, wing: 100,
    dawnLeft: 0, bloomLeft: 0, danger: 0, pullFrom: null,
    particles: [], message: '', messageT: 0, objective: '',
    events: [], loseReason: '', time: 0, paused: false,
  };
}

function startNight(st, index) {
  st.nightIndex = index;
  st.night = makeNight(st.seed, index);
  st.nightDone = 0;
  st.chain = 0;
  st.pollen = false;
  st.dawnLeft = st.night.cfg.dawnSecs;
  st.target = st.night.blooms[0];
  st.target.state = 'open';
  st.bloomLeft = st.night.cfg.openSecs;
  st.moth = {
    x: STRIP.x, y: 13, z: STRIP.z + 40, heading: 0, bank: 0,
    speed: 16, vx: 0, vz: 16, vy: 0, cruise: 17,
  };
  st.phase = 'play';
  st.objective = objectiveFor(st, st.target);
  st.message = st.night.cfg.label;
  st.messageT = 2.6;
  return st;
}

// The objective names the canopy tier, the altitude and the direction of
// the climb or dive, so the altitude decision is read before it is flown.
function objectiveFor(st, b) {
  const delta = b.h - st.moth.y;
  const dir = delta > 4 ? 'UP to' : delta < -4 ? 'DOWN to' : 'to';
  const place = `the ${b.tier} ${b.where} ${b.species.name} · ${Math.round(b.h)} m`;
  return st.pollen
    ? `Carry pollen ${dir} ${place}`
    : `Touch ${place} to load pollen`;
}

function nextTarget(st) {
  const nxt = st.night.blooms.find(b => b.state === 'bud');
  if (!nxt) { st.target = null; return; }
  nxt.state = 'open';
  st.target = nxt;
  st.bloomLeft = st.night.cfg.openSecs;
  st.objective = objectiveFor(st, nxt);
}

function say(st, msg, secs = 2.2) { st.message = msg; st.messageT = secs; }

function touchBloom(st) {
  const b = st.target;
  b.state = 'done';
  if (!st.pollen) {
    st.pollen = true;
    st.events.push('pickup');
    say(st, `Pollen loaded from the ${b.species.name}`);
  } else {
    st.chain += 1;
    st.bestChain = Math.max(st.bestChain, st.chain);
    st.nightDone += 1;
    st.totalDone += 1;
    // Wing integrity is the multiplier: clean wings pay up to 1.5x.
    const pts = Math.round(100 * st.chain * (0.5 + st.wing / 100));
    st.score += pts;
    st.events.push('chime:' + st.chain);
    say(st, st.chain >= 2 ? `${b.species.name} pollinated · chain ×${st.chain} · +${pts}` : `${b.species.name} pollinated · +${pts}`);
    for (let i = 0; i < 22; i++) {
      st.particles.push({
        x: b.x, y: b.h + 1, z: b.z,
        vx: (Math.random() - 0.5) * 7, vy: 2 + Math.random() * 5, vz: (Math.random() - 0.5) * 7,
        life: 1, kind: 'pollen',
      });
    }
  }
  if (st.nightDone >= st.night.cfg.blooms) {
    st.target = null;
    st.phase = 'land';
    st.objective = st.nightIndex >= NIGHTS.length - 1
      ? 'Sixty blooms awake — land low and slow on the moonlit strip'
      : 'Twelve blooms awake — land low and slow on the moonlit strip';
    say(st, 'Night’s work done. Come home to the strip.', 3.2);
    st.events.push('fanfare');
  } else {
    nextTarget(st);
  }
}

// One fixed simulation step. input: {turn, climb, throttle, boost}
export function step(st, dt, input) {
  if (st.phase !== 'play' && st.phase !== 'land') return st;
  const m = st.moth, cfg = st.night.cfg;
  st.time += dt;
  if (st.messageT > 0) { st.messageT -= dt; if (st.messageT <= 0) st.message = ''; }

  m.heading += input.turn * 1.12 * dt;
  m.bank += (input.turn * 0.75 - m.bank) * Math.min(1, dt * 5);
  m.cruise = Math.max(9, Math.min(27, m.cruise + input.throttle * 11 * dt));
  const wantSpeed = m.cruise + (input.boost ? 8 : 0);
  const fx = Math.sin(m.heading), fz = Math.cos(m.heading);
  const gust = cfg.gust * Math.sin(st.time * 0.35 + st.nightIndex * 2);
  const blend = Math.min(1, dt * 1.7);
  m.vx += (fx * wantSpeed + gust - m.vx) * blend;
  m.vz += (fz * wantSpeed - m.vz) * blend;
  m.vy += (input.climb * 9.5 - m.vy) * Math.min(1, dt * 3.2);

  // Lantern gravity: light pulls, and up close it burns.
  st.danger = 0; st.pullFrom = null;
  let burning = false;
  for (const l of st.night.lanterns) {
    const dx = l.x - m.x, dy = l.h - m.y, dz = l.z - m.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 44 && d > 0.01) {
      const pull = cfg.pull * Math.pow(1 - d / 44, 1.4);
      m.vx += (dx / d) * pull * dt * 5.0;
      m.vz += (dz / d) * pull * dt * 5.0;
      m.vy += (dy / d) * pull * dt * 1.1;
      if (d < 30) st.pullFrom = l;
      st.danger = Math.max(st.danger, Math.max(0, (17 - d) / 17));
      if (d < 13) {
        burning = true;
        st.wing -= (13 - d) * 2.7 * dt;
      }
    }
  }
  if (burning && Math.random() < 0.75) {
    st.particles.push({
      x: m.x + (Math.random() - 0.5) * 4, y: m.y, z: m.z + (Math.random() - 0.5) * 4,
      vx: -m.vx * 0.25, vy: 2.5, vz: -m.vz * 0.25, life: 1, kind: 'ember',
    });
    if (Math.random() < 0.3) st.events.push('crackle');
  }
  if (st.pollen && Math.random() < 0.55) {
    st.particles.push({
      x: m.x, y: m.y - 0.6, z: m.z,
      vx: -m.vx * 0.18 + (Math.random() - 0.5), vy: -0.8, vz: -m.vz * 0.18,
      life: 0.9, kind: 'pollen',
    });
  }

  m.x += m.vx * dt; m.z += m.vz * dt; m.y += m.vy * dt;
  m.y = Math.max(2.4, Math.min(56, m.y));
  m.speed = Math.hypot(m.vx, m.vz);
  // The dark hedge at the meadow's edge turns you back.
  const rr = Math.hypot(m.x, m.z);
  if (rr > 440) {
    m.vx -= (m.x / rr) * 26 * dt; m.vz -= (m.z / rr) * 26 * dt;
    say(st, 'The dark hedge — turn back to the garden', 1.4);
  }

  // Particles
  for (const p of st.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= (p.kind === 'ember' ? 1.2 : 2.4) * dt;
    p.life -= dt * 0.85;
  }
  st.particles = st.particles.filter(p => p.life > 0).slice(-260);

  // Dew mends wings.
  for (const d of st.night.dew) {
    if (!d.taken && Math.hypot(d.x - m.x, d.y - m.y, d.z - m.z) < 7) {
      d.taken = true;
      st.wing = Math.min(100, st.wing + 16);
      say(st, 'Dew on your wings · +16% integrity');
      st.events.push('pickup');
    }
  }

  if (st.phase === 'play') {
    st.dawnLeft -= dt;
    st.bloomLeft -= dt;
    if (st.target) {
      const b = st.target;
      // Tight touch window: right place AND right altitude, or no touch.
      if (Math.hypot(b.x - m.x, b.z - m.z) < TOUCH.radius &&
          Math.abs(b.h - m.y) < TOUCH.altitude) {
        touchBloom(st);
      } else if (st.bloomLeft <= 0) {
        b.state = 'wilted';
        const broke = st.chain;
        st.chain = 0;
        st.events.push('wilt');
        say(st, broke >= 2 ? `It closed. Chain ×${broke} broken.` : 'It closed before you reached it.', 2.6);
        nextTarget(st);
      }
    }
    if (st.dawnLeft <= 0 && st.phase === 'play') {
      st.phase = 'lose'; st.loseReason = 'DAWN CAME FIRST';
    }
  } else if (st.phase === 'land') {
    const overStrip = Math.abs(m.x - STRIP.x) < STRIP.width / 2 + 5 &&
      Math.abs(m.z - STRIP.z) < STRIP.length / 2;
    if (overStrip && m.y < 5.2 && m.speed < 25) {
      st.wing = Math.min(100, st.wing + 35);
      st.score += Math.round(st.wing) * 2;
      st.phase = st.nightIndex >= NIGHTS.length - 1 ? 'win' : 'nightdone';
      st.events.push('fanfare');
    } else if (overStrip) {
      say(st, 'Too high or too fast — sink gently onto the strip', 1.2);
    }
  }
  if (st.wing <= 0) {
    st.wing = 0;
    st.phase = 'lose'; st.loseReason = 'YOUR WINGS GAVE OUT';
  }
  return st;
}

// ---- deterministic screenshot poses ------------------------------------
function shotPose(name) {
  const st = newState(SEED);
  // Poses span the campaign so the contact sheet itself proves the scale:
  // cover on the lantern-dense fifth night, chain on night 2, lantern
  // burn on night 4, strip landing with all 60 blooms awake.
  startNight(st, name === 'chain' ? 1 : name === 'lantern' ? 3 : name === 'strip' || name === 'cover' ? 4 : 0);
  st.message = '';
  if (name === 'cover') {
    st.phase = 'title';
    // Aim the cover at a HIGH tree-canopy bloom: altitude is the game.
    const b = st.night.blooms.find(bl => bl.tier === 'HIGH') || st.target;
    st.target.state = 'bud';
    st.target = b; b.state = 'open';
    st.moth.x = b.x - 34; st.moth.z = b.z - 88; st.moth.y = b.h - 8;
    st.moth.heading = Math.atan2(b.x - st.moth.x, b.z - st.moth.z) - 0.3;
    st.pollen = true;
  } else if (name === 'chain') {
    for (let i = 0; i < 5; i++) st.night.blooms[i].state = 'done';
    st.target = st.night.blooms[5]; st.target.state = 'open';
    st.pollen = true; st.chain = 5; st.bestChain = 5;
    st.totalDone = 17; st.nightDone = 5; st.score = 2840; st.wing = 88;
    st.bloomLeft = 15;
    const prev = st.night.blooms[4], b = st.target;
    st.moth.x = prev.x + (b.x - prev.x) * 0.66;
    st.moth.z = prev.z + (b.z - prev.z) * 0.66;
    // Mid-climb or mid-dive between canopy tiers: the trail slopes with it.
    st.moth.y = prev.h + (b.h - prev.h) * 0.66;
    st.moth.heading = Math.atan2(b.x - st.moth.x, b.z - st.moth.z) - 0.34;
    st.objective = objectiveFor(st, b);
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      st.particles.push({
        x: st.moth.x - Math.sin(st.moth.heading) * t * 34 + Math.sin(i * 2.7) * 2.4,
        y: st.moth.y + 0.9 - t * (st.moth.y - prev.h) * 0.85,
        z: st.moth.z - Math.cos(st.moth.heading) * t * 34,
        vx: 0, vy: 0, vz: 0, life: 0.35 + (1 - t) * 0.65, kind: 'pollen',
      });
    }
  } else if (name === 'lantern') {
    const l = st.night.lanterns[0];
    st.pollen = true; st.chain = 3; st.totalDone = 42; st.nightDone = 6;
    st.score = 1130; st.wing = 61; st.danger = 0.82; st.pullFrom = l;
    st.moth.x = l.x - 24; st.moth.z = l.z - 13; st.moth.y = l.h + 1.5;
    const b = st.target;
    st.moth.heading = Math.atan2(l.x - st.moth.x, l.z - st.moth.z) - 0.58;
    st.moth.bank = 0.55;
    st.objective = objectiveFor(st, b);
    for (let i = 0; i < 34; i++) {
      st.particles.push({
        x: st.moth.x + Math.sin(i * 3.9) * 5 - i * 0.35,
        y: st.moth.y + Math.cos(i * 2.3) * 2.6,
        z: st.moth.z - i * 0.8,
        vx: 0, vy: 0, vz: 0, life: 0.3 + (i % 7) / 10, kind: 'ember',
      });
    }
  } else if (name === 'strip') {
    for (let i = 0; i < 12; i++) st.night.blooms[i].state = 'done';
    st.phase = 'land'; st.target = null;
    st.totalDone = 60; st.nightDone = 12; st.chain = 0;
    st.score = 13960; st.wing = 74; st.pollen = true;
    st.moth.x = STRIP.x + 3; st.moth.z = STRIP.z - 64; st.moth.y = 8.5;
    st.moth.heading = 0.03; st.moth.cruise = 14; st.moth.speed = 14;
    st.objective = 'Sixty blooms awake — land low and slow on the moonlit strip';
  }
  st.moth.speed = st.moth.cruise;
  // Stage the deterministic scenes clear of hedgerow trees.
  const subjects = [{ x: st.moth.x, z: st.moth.z }];
  if (st.target) subjects.push(st.target);
  if (st.pullFrom) subjects.push(st.pullFrom);
  st.night.trees = st.night.trees.filter(t =>
    subjects.every(o => Math.hypot(t.x - o.x, t.z - o.z) > 36));
  return st;
}

// ---- autotest ------------------------------------------------------------
function autotest() {
  const checks = [];
  const ok = (name, cond) => checks.push([name, !!cond]);
  const idle = { turn: 0, climb: 0, throttle: 0, boost: false };

  ok('scale is 5 nights x 12 = 60 blooms',
    TOTAL_BLOOMS === 60 && NIGHTS.length === 5 && NIGHTS.every(n => n.blooms === 12));
  ok('lanterns escalate 5/8/11/14/17, pull and post height rise, timers tighten',
    NIGHTS.map(n => n.lanterns).join('/') === '5/8/11/14/17' &&
    NIGHTS.every((n, i) => i === 0 ||
      (n.pull > NIGHTS[i - 1].pull && n.lampH[1] > NIGHTS[i - 1].lampH[1] &&
       n.openSecs < NIGHTS[i - 1].openSecs)));
  // Canopy altitude is real on every night: all three tiers present, in
  // their bands, and consecutive route blooms never share a tier.
  const band = { LOW: [4, 6.5], MID: [14, 18], HIGH: [26, 32] };
  let canopyOk = true;
  for (let n = 0; n < NIGHTS.length; n++) {
    const night = makeNight(7, n);
    const tiers = new Set(night.blooms.map(b => b.tier));
    if (tiers.size !== 3) canopyOk = false;
    night.blooms.forEach((b, i) => {
      if (b.h < band[b.tier][0] || b.h > band[b.tier][1]) canopyOk = false;
      if (i > 0 && b.tier === night.blooms[i - 1].tier) canopyOk = false;
    });
    if (night.lanterns.length !== NIGHTS[n].lanterns) canopyOk = false;
  }
  ok('every night opens LOW/MID/HIGH canopy blooms, tier changes each leg', canopyOk);

  let st = startNight(newState(7), 0);
  const b0 = st.target;
  st.moth.x = b0.x; st.moth.z = b0.z; st.moth.y = b0.h;
  step(st, 1 / 60, idle);
  ok('touching an open bloom loads pollen', st.pollen === true && b0.state === 'done');
  const b1 = st.target;
  st.moth.x = b1.x; st.moth.z = b1.z; st.moth.y = b1.h;
  step(st, 1 / 60, idle);
  ok('next bloom pollinates and starts the chain',
    st.totalDone === 1 && st.chain === 1 && st.score > 0 && st.pollen === true);

  // Altitude gate: directly over a bloom at the wrong altitude is no touch.
  const alt = startNight(newState(7), 0);
  const low = alt.target; // first bloom is LOW meadow
  alt.moth.x = low.x; alt.moth.z = low.z; alt.moth.y = low.h + 11;
  alt.moth.vx = 0; alt.moth.vz = 0; alt.moth.cruise = 9;
  step(alt, 1 / 60, idle);
  const flewOver = !alt.pollen && low.state === 'open';
  alt.moth.y = low.h; alt.moth.vx = 0; alt.moth.vz = 0;
  step(alt, 1 / 60, idle);
  ok('wrong altitude over a LOW bloom does not touch; its altitude does',
    flewOver && alt.pollen === true && low.state === 'done');

  const high = startNight(newState(7), 4);
  const canopyBloom = high.night.blooms.find(b => b.tier === 'HIGH');
  high.target.state = 'bud';
  high.target = canopyBloom; canopyBloom.state = 'open';
  high.moth.x = canopyBloom.x; high.moth.z = canopyBloom.z; high.moth.y = 5;
  high.moth.vx = 0; high.moth.vz = 0; high.moth.cruise = 9;
  step(high, 1 / 60, idle);
  const stayedLow = !high.pollen && canopyBloom.state === 'open';
  high.moth.y = canopyBloom.h; high.moth.vx = 0; high.moth.vz = 0;
  step(high, 1 / 60, idle);
  ok('a HIGH canopy bloom must be climbed to, not cruised under',
    stayedLow && high.pollen === true && canopyBloom.h >= 26);

  // Lantern gravity deflects a moth that flies past it.
  const withLamp = startNight(newState(7), 0);
  const lamp = withLamp.night.lanterns[0];
  withLamp.moth.x = lamp.x - 26; withLamp.moth.z = lamp.z - 30;
  withLamp.moth.y = lamp.h; withLamp.moth.heading = 0;
  withLamp.moth.vx = 0; withLamp.moth.vz = 16;
  const noLamp = startNight(newState(7), 0);
  noLamp.night.lanterns = [];
  Object.assign(noLamp.moth, { ...withLamp.moth });
  for (let i = 0; i < 90; i++) { step(withLamp, 1 / 60, idle); step(noLamp, 1 / 60, idle); }
  ok('lantern light pulls the moth off its line', withLamp.moth.x > noLamp.moth.x + 1.5);

  const burn = startNight(newState(7), 0);
  const bl = burn.night.lanterns[0];
  burn.moth.x = bl.x + 6; burn.moth.z = bl.z; burn.moth.y = bl.h;
  burn.moth.vx = 0; burn.moth.vz = 0; burn.moth.cruise = 9;
  for (let i = 0; i < 30; i++) step(burn, 1 / 60, idle);
  ok('close lantern light scorches wing integrity', burn.wing < 92 && burn.danger > 0.3);

  const wiltSt = startNight(newState(7), 0);
  wiltSt.chain = 4; wiltSt.pollen = true; wiltSt.bloomLeft = 0.01;
  const wilted = wiltSt.target;
  wiltSt.moth.x = wilted.x + 200; wiltSt.moth.z = wilted.z + 200;
  step(wiltSt, 0.05, idle);
  ok('a bloom closing breaks the chain', wiltSt.chain === 0 && wilted.state === 'wilted' && wiltSt.target !== wilted);

  const dewSt = startNight(newState(7), 0);
  dewSt.wing = 50;
  const dew = dewSt.night.dew[0];
  dewSt.moth.x = dew.x; dewSt.moth.y = dew.y; dewSt.moth.z = dew.z;
  step(dewSt, 1 / 60, idle);
  ok('dew mends wings', dewSt.wing > 60 && dew.taken);

  const land = startNight(newState(7), 0);
  land.phase = 'land'; land.target = null; land.nightDone = 12; land.totalDone = 12;
  land.moth.x = STRIP.x; land.moth.z = STRIP.z; land.moth.y = 4;
  land.moth.vx = 0; land.moth.vz = 12; land.moth.cruise = 12;
  step(land, 1 / 60, idle);
  ok('landing on the moonlit strip ends the night', land.phase === 'nightdone');

  const finale = startNight(newState(7), 4);
  finale.phase = 'land'; finale.target = null;
  finale.nightDone = 12; finale.totalDone = 60;
  finale.moth.x = STRIP.x; finale.moth.z = STRIP.z; finale.moth.y = 4;
  finale.moth.vx = 0; finale.moth.vz = 12; finale.moth.cruise = 12;
  step(finale, 1 / 60, idle);
  ok('landing after night 5 wins the 60-bloom campaign', finale.phase === 'win');

  const passed = checks.filter(c => c[1]).length;
  const text = checks.map(([n, p]) => `${p ? 'PASS' : 'FAIL'} ${n}`).join('\n') +
    `\n${passed}/${checks.length} checks passed`;
  document.getElementById('autotest').textContent = text;
  document.title = `AUTOTEST ${passed}/${checks.length}`;
  const view = shotPose('chain');
  draw(ctx, canvas.width, canvas.height, view, 3.2);
  return text;
}

// ---- live play -----------------------------------------------------------
let state = SHOT ? shotPose(SHOT) : startNight(newState(SEED), 0);
if (!SHOT) state.phase = 'title';
const keys = new Set();
let mouse = { x: 0, y: 0, active: false, down: false };

function advance() {
  audio.startAudio();
  if (state.phase === 'title') {
    const keep = state;
    state = startNight(newState(SEED), 0);
    state.score = keep.score;
  } else if (state.phase === 'nightdone') {
    const { score, totalDone, bestChain, wing } = state;
    state = startNight(state, state.nightIndex + 1);
    state.score = score; state.totalDone = totalDone;
    state.bestChain = bestChain; state.wing = wing;
  } else if (state.phase === 'win' || state.phase === 'lose') {
    state = startNight(newState(SEED), 0);
  }
}

addEventListener('keydown', e => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  audio.startAudio();
  if (e.code === 'Enter' || e.code === 'Space') advance();
  if (e.code === 'KeyP') state.paused = !state.paused;
  if (e.code === 'KeyM') audio.toggleMute();
  if (e.code === 'KeyR') state = startNight(newState(SEED), 0);
});
addEventListener('keyup', e => keys.delete(e.code));
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  mouse.active = true;
});
canvas.addEventListener('mousedown', () => { mouse.down = true; advance(); });
addEventListener('mouseup', () => { mouse.down = false; });

function readInput() {
  let turn = 0, climb = 0, throttle = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) turn -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) turn += 1;
  if (keys.has('ArrowUp')) climb += 1;
  if (keys.has('ArrowDown')) climb -= 1;
  if (keys.has('KeyW')) throttle += 1;
  if (keys.has('KeyS')) throttle -= 1;
  if (mouse.active && turn === 0 && Math.abs(mouse.x) > 0.08) {
    turn = Math.max(-1, Math.min(1, mouse.x * 1.7));
  }
  if (mouse.active && climb === 0 && Math.abs(mouse.y) > 0.12) {
    climb = Math.max(-1, Math.min(1, -mouse.y * 1.5));
  }
  return { turn, climb, throttle, boost: keys.has('ShiftLeft') || keys.has('ShiftRight') || mouse.down };
}

if (AUTOTEST) {
  autotest();
} else if (SHOT) {
  draw(ctx, canvas.width, canvas.height, state, 3.2);
} else {
  let last = performance.now();
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!state.paused) {
      if (state.phase === 'play' || state.phase === 'land') {
        step(state, dt, readInput());
      } else {
        state.time += dt;
        // title/end screens drift gently over the meadow
        state.moth.heading += dt * 0.05;
        state.moth.x += Math.sin(state.moth.heading) * dt * 6;
        state.moth.z += Math.cos(state.moth.heading) * dt * 6;
      }
      for (const ev of state.events.splice(0)) {
        if (ev.startsWith('chime:')) audio.chime(parseInt(ev.slice(6), 10));
        else if (audio[ev]) audio[ev]();
      }
      audio.setHum(state.moth.speed, state.danger);
    }
    draw(ctx, canvas.width, canvas.height, state, now / 1000);
    if (state.paused) {
      ctx.textAlign = 'center';
      ctx.font = '800 44px system-ui, sans-serif'; ctx.fillStyle = '#fff3d6';
      ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
      ctx.textAlign = 'left';
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
