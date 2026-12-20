// MOTHLIGHT renderer: a moonlit chase view drawn on canvas 2D.
// The moth stays large in frame; the meadow, river, hedgerows and the
// moonlit strip give the terrain; lit instruments carry altitude, speed,
// heading, wing integrity and the pollination chain.
import { STRIP, riverX, TOTAL_BLOOMS } from './world.js';

const TAU = Math.PI * 2;
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

export function makeCamera(moth) {
  const fx = Math.sin(moth.heading), fz = Math.cos(moth.heading);
  return {
    x: moth.x - fx * 16, y: moth.y + 4.8, z: moth.z - fz * 16,
    fx, fz, rx: fz, rz: -fx, pitch: 0.13,
  };
}

export function project(cam, W, H, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cz = dx * cam.fx + dz * cam.fz;
  if (cz < 1.2) return null;
  const cx = dx * cam.rx + dz * cam.rz;
  const f = H * 1.05;
  return {
    x: W / 2 + (cx / cz) * f,
    y: H * 0.34 - ((dy - cz * Math.tan(cam.pitch)) / cz) * f,
    z: cz, s: f / cz,
  };
}

function poly(ctx, pts, fill) {
  if (pts.some(p => !p)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
}

function groundCircle(ctx, cam, W, H, x, z, r, stroke, width, dash) {
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const p = project(cam, W, H, x + Math.sin(a) * r, 0.15, z + Math.cos(a) * r);
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = stroke; ctx.lineWidth = width;
  ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]);
}

export function draw(ctx, W, H, st, time) {
  const moth = st.moth, cam = makeCamera(moth);
  const horizon = H * 0.46 - Math.tan(cam.pitch) * H * 1.05 * 0 + H * 0.02;
  // ---- sky -------------------------------------------------------------
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  sky.addColorStop(0, '#060d2e'); sky.addColorStop(0.55, '#12255c'); sky.addColorStop(1, '#2b4a7a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // stars, parallaxed by heading
  for (let i = 0; i < 170; i++) {
    const sx = ((i * 733.7 - moth.heading * 260) % W + W) % W;
    const sy = (i * 389.3) % (H * 0.42);
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.7 + i * 1.7));
    ctx.fillStyle = `rgba(230,238,255,${0.75 * tw})`;
    const r = i % 11 === 0 ? 2 : 1.15;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
  }
  // moon with halo
  const moonX = W * 0.79 - Math.sin(moth.heading) * 90, moonY = H * 0.15;
  const halo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 130);
  halo.addColorStop(0, 'rgba(240,244,255,0.5)'); halo.addColorStop(1, 'rgba(240,244,255,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(moonX, moonY, 130, 0, TAU); ctx.fill();
  ctx.fillStyle = '#eef1ff'; ctx.beginPath(); ctx.arc(moonX, moonY, 34, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(180,190,225,0.55)';
  [[-10, -6, 7], [12, 8, 5], [4, -15, 4]].forEach(([ox, oy, r]) => {
    ctx.beginPath(); ctx.arc(moonX + ox, moonY + oy, r, 0, TAU); ctx.fill();
  });
  // distant hills
  ctx.beginPath(); ctx.moveTo(0, horizon + 6);
  for (let x = 0; x <= W; x += 32) {
    const y = horizon - 26 - 30 * Math.abs(Math.sin(x * 0.004 + moth.heading * 1.6)) - 12 * Math.sin(x * 0.011);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, horizon + 6); ctx.closePath();
  ctx.fillStyle = '#0d2140'; ctx.fill();

  // distant hedgerow silhouettes along the horizon
  ctx.fillStyle = '#143d2e';
  for (let i = 0; i < 34; i++) {
    const hx = ((i * 97.3 - moth.heading * 180) % (W + 120) + W + 120) % (W + 120) - 60;
    const hr = 16 + (i * 29 % 26);
    ctx.beginPath(); ctx.arc(hx, horizon + 14, hr, Math.PI, TAU); ctx.fill();
  }
  // ---- ground ----------------------------------------------------------
  const gnd = ctx.createLinearGradient(0, horizon, 0, H);
  gnd.addColorStop(0, '#21543f'); gnd.addColorStop(0.5, '#174233'); gnd.addColorStop(1, '#0d2c21');
  ctx.fillStyle = gnd; ctx.fillRect(0, horizon, W, H - horizon);
  // meadow patches: a checker of mown and wild grass sliding under you
  const cell = 44, cells = [];
  const gx0 = Math.floor((cam.x - 460) / cell), gx1 = Math.floor((cam.x + 460) / cell);
  const gz0 = Math.floor((cam.z - 460) / cell), gz1 = Math.floor((cam.z + 460) / cell);
  for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
    const cx = gx * cell + cell / 2, cz = gz * cell + cell / 2;
    const depth = (cx - cam.x) * cam.fx + (cz - cam.z) * cam.fz;
    if (depth < 4 || depth > 470) continue;
    cells.push({ gx, gz, depth });
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const c of cells) {
    const x0 = c.gx * cell, z0 = c.gz * cell;
    const pts = [
      project(cam, W, H, x0, 0, z0), project(cam, W, H, x0 + cell, 0, z0),
      project(cam, W, H, x0 + cell, 0, z0 + cell), project(cam, W, H, x0, 0, z0 + cell),
    ];
    const wild = (c.gx + c.gz) % 2 === 0;
    poly(ctx, pts, wild ? 'rgba(64,138,92,0.30)' : 'rgba(30,92,66,0.30)');
  }
  // the river, catching moonlight
  for (let i = 0; i < 28; i++) {
    const t0 = i / 28, t1 = (i + 1) / 28;
    const z0 = -380 + t0 * 760, z1 = -380 + t1 * 760;
    const wdt = 17;
    const pts = [
      project(cam, W, H, riverX(t0) - wdt, 0.12, z0), project(cam, W, H, riverX(t0) + wdt, 0.12, z0),
      project(cam, W, H, riverX(t1) + wdt, 0.12, z1), project(cam, W, H, riverX(t1) - wdt, 0.12, z1),
    ];
    poly(ctx, pts, 'rgba(70,130,200,0.55)');
    const mid0 = project(cam, W, H, riverX(t0), 0.2, z0);
    const mid1 = project(cam, W, H, riverX(t1), 0.2, z1);
    if (mid0 && mid1) {
      ctx.strokeStyle = `rgba(210,230,255,${0.25 + 0.2 * Math.sin(time * 2 + i)})`;
      ctx.lineWidth = Math.max(1, mid0.s * 0.5);
      ctx.beginPath(); ctx.moveTo(mid0.x, mid0.y); ctx.lineTo(mid1.x, mid1.y); ctx.stroke();
    }
  }
  // wildflower specks scattered through the grass
  for (let i = 0; i < 240; i++) {
    const a = i * 2.39996, rad = 18 + (i * 37 % 250);
    const wx = moth.x + Math.sin(a) * rad, wz = moth.z + Math.cos(a) * rad;
    const p = project(cam, W, H, wx, 0.7, wz);
    if (!p || p.z > 300) continue;
    ctx.fillStyle = ['rgba(255,170,210,0.8)', 'rgba(255,226,122,0.8)', 'rgba(240,244,255,0.75)'][i % 3];
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, p.s * 0.16), 0, TAU); ctx.fill();
  }
  drawStrip(ctx, cam, W, H, st, time);

  // lantern light-gravity fields on the grass: dashed amber = pull,
  // solid ember ring = wings burn inside it. Shape and label, not colour alone.
  for (const l of st.night.lanterns) {
    groundCircle(ctx, cam, W, H, l.x, l.z, 34, 'rgba(255,176,66,0.4)', 2, [7, 7]);
    groundCircle(ctx, cam, W, H, l.x, l.z, 11, 'rgba(255,92,52,0.65)', 2.5, []);
  }
  // target bloom ground circle
  if (st.target) {
    const pulse = 8 + Math.sin(time * 4) * 1.6;
    groundCircle(ctx, cam, W, H, st.target.x, st.target.z, pulse, 'rgba(255,215,106,0.9)', 3, []);
    groundCircle(ctx, cam, W, H, st.target.x, st.target.z, pulse + 4, 'rgba(255,215,106,0.35)', 2, [4, 6]);
  }

  // ---- entities, far to near ------------------------------------------
  const ents = [];
  for (const t of st.night.trees) ents.push({ kind: 'tree', o: t, z: depth(cam, t.x, t.z) });
  for (const b of st.night.blooms) ents.push({ kind: 'bloom', o: b, z: depth(cam, b.x, b.z) });
  for (const l of st.night.lanterns) ents.push({ kind: 'lantern', o: l, z: depth(cam, l.x, l.z) });
  for (const d of st.night.dew) if (!d.taken) ents.push({ kind: 'dew', o: d, z: depth(cam, d.x, d.z) });
  ents.sort((a, b) => b.z - a.z);
  for (const e of ents) {
    if (e.z < (e.kind === 'tree' ? 24 : e.kind === 'lantern' ? 13 : 2) || e.z > 560) continue;
    if (e.kind === 'tree') drawTree(ctx, cam, W, H, e.o);
    else if (e.kind === 'bloom') drawBloom(ctx, cam, W, H, e.o, st, time);
    else if (e.kind === 'lantern') drawLantern(ctx, cam, W, H, e.o, time);
    else drawDew(ctx, cam, W, H, e.o, time);
  }

  // particles: gold pollen dust, orange embers off scorched wings
  for (const p of st.particles) {
    const s = project(cam, W, H, p.x, p.y, p.z);
    if (!s) continue;
    ctx.fillStyle = p.kind === 'ember'
      ? `rgba(255,${120 + Math.floor(p.life * 90)},40,${p.life})`
      : `rgba(255,215,106,${p.life * 0.9})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, Math.min(6.5, Math.max(1.2, s.s * (p.kind === 'ember' ? 0.22 : 0.3))), 0, TAU); ctx.fill();
  }
  // fireflies drifting over the grass
  for (let i = 0; i < 26; i++) {
    const fx = moth.x + Math.sin(i * 12.9 + time * 0.24) * 90;
    const fz = moth.z + Math.cos(i * 7.3 + time * 0.19) * 90;
    const s = project(cam, W, H, fx, 3 + (i % 5) + Math.sin(time + i) * 1.2, fz);
    if (!s) continue;
    ctx.fillStyle = `rgba(190,255,170,${0.25 + 0.5 * Math.abs(Math.sin(time * 1.3 + i * 2.1))})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, 2, 0, TAU); ctx.fill();
  }

  // light pulling at the moth: visible streaks from lantern to wings
  if (st.pullFrom) {
    const lp = project(cam, W, H, st.pullFrom.x, st.pullFrom.h, st.pullFrom.z);
    if (lp) {
      for (let i = 0; i < 5; i++) {
        const t = (time * 1.6 + i / 5) % 1;
        const x = lerp(lp.x, W / 2, t), y = lerp(lp.y, H * 0.62, t) + Math.sin(t * 9 + i) * 9;
        ctx.fillStyle = `rgba(255,190,80,${0.85 * (1 - t)})`;
        ctx.beginPath(); ctx.arc(x, y, 3.2 - t * 1.6, 0, TAU); ctx.fill();
      }
    }
  }

  drawMoth(ctx, W, H, st, time, cam);

  // danger vignette: the light is winning
  if (st.danger > 0.03) {
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.85);
    v.addColorStop(0, 'rgba(255,90,30,0)');
    v.addColorStop(1, `rgba(255,80,25,${0.42 * st.danger * (0.8 + 0.2 * Math.sin(time * 9))})`);
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  drawHud(ctx, W, H, st, time);
  if (st.phase === 'title') drawTitle(ctx, W, H, st, time);
  if (st.phase === 'nightdone' || st.phase === 'win' || st.phase === 'lose') drawEnd(ctx, W, H, st);
  if (st.message && st.phase === 'play') {
    ctx.textAlign = 'center';
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(4,10,24,0.55)';
    const wdt = ctx.measureText(st.message).width + 44;
    roundRect(ctx, W / 2 - wdt / 2, H * 0.2 - 26, wdt, 48, 12); ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(st.message, W / 2, H * 0.2 + 9);
  }
}

function depth(cam, x, z) { return (x - cam.x) * cam.fx + (z - cam.z) * cam.fz; }

function drawStrip(ctx, cam, W, H, st, time) {
  const { x, z, length, width } = STRIP;
  const corners = [
    [x - width / 2, z - length / 2], [x + width / 2, z - length / 2],
    [x + width / 2, z + length / 2], [x - width / 2, z + length / 2],
  ].map(([px, pz]) => project(cam, W, H, px, 0.1, pz));
  poly(ctx, corners, st.phase === 'land' ? '#3d6b4a' : '#2c5741');
  // mown stripes
  for (let i = 0; i < 6; i++) {
    const z0 = z - length / 2 + (length / 6) * i, z1 = z0 + length / 6;
    const pts = [
      project(cam, W, H, x - width / 2, 0.14, z0), project(cam, W, H, x + width / 2, 0.14, z0),
      project(cam, W, H, x + width / 2, 0.14, z1), project(cam, W, H, x - width / 2, 0.14, z1),
    ];
    if (i % 2 === 0) poly(ctx, pts, 'rgba(190,230,190,0.13)');
  }
  // centre dashes and threshold bars, moon-pale
  for (let i = 0; i < 7; i++) {
    const z0 = z - length / 2 + 12 + i * 19;
    const pts = [
      project(cam, W, H, x - 0.8, 0.18, z0), project(cam, W, H, x + 0.8, 0.18, z0),
      project(cam, W, H, x + 0.8, 0.18, z0 + 9), project(cam, W, H, x - 0.8, 0.18, z0 + 9),
    ];
    poly(ctx, pts, 'rgba(240,246,255,0.75)');
  }
  // edge lights: cool white, deliberately unlike the amber lanterns
  for (let i = 0; i <= 8; i++) {
    const zz = z - length / 2 + (length / 8) * i;
    for (const side of [-1, 1]) {
      const p = project(cam, W, H, x + side * (width / 2 + 1.5), 0.8, zz);
      if (!p) continue;
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(4, p.s * 1.6));
      glow.addColorStop(0, 'rgba(200,225,255,0.9)'); glow.addColorStop(1, 'rgba(200,225,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(4, p.s * 1.6), 0, TAU); ctx.fill();
    }
  }
  if (st.phase === 'land') {
    groundCircle(ctx, cam, W, H, x, z, 26 + Math.sin(time * 4) * 3, 'rgba(200,225,255,0.9)', 3, []);
  }
}

function drawTree(ctx, cam, W, H, t) {
  const base = project(cam, W, H, t.x, 0, t.z);
  const top = project(cam, W, H, t.x, t.h, t.z);
  if (!base || !top) return;
  ctx.strokeStyle = '#2a1d14'; ctx.lineWidth = Math.max(1, base.s * 0.55);
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y + base.s * 2); ctx.stroke();
  const r = Math.min(96, Math.max(2, base.s * t.r));
  const tones = ['#155040', '#1a5c46', '#124739'];
  ctx.fillStyle = tones[Math.floor(t.tone * 3) % 3];
  for (const [ox, oy, rr] of [[0, 0, 1], [-0.55, 0.35, 0.7], [0.55, 0.3, 0.72], [0, -0.5, 0.66]]) {
    ctx.beginPath(); ctx.arc(top.x + ox * r, top.y + oy * r, r * rr, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(190,215,255,0.35)'; ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.beginPath(); ctx.arc(top.x, top.y - r * 0.12, r * 0.98, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
}

function drawBloom(ctx, cam, W, H, b, st, time) {
  const sway = Math.sin(time * 1.4 + b.sway) * 0.5;
  const base = project(cam, W, H, b.x, 0, b.z);
  const head = project(cam, W, H, b.x + sway, b.h, b.z);
  if (!base || !head) return;
  const isTarget = st.target === b;
  // beam of moonlight on the bloom you must reach
  if (isTarget) {
    const grad = ctx.createLinearGradient(0, head.y - head.s * 26, 0, base.y);
    grad.addColorStop(0, 'rgba(255,225,140,0)');
    grad.addColorStop(1, 'rgba(255,225,140,0.30)');
    ctx.fillStyle = grad;
    const bw = Math.max(6, head.s * 2.4);
    ctx.fillRect(head.x - bw / 2, head.y - head.s * 26, bw, base.y - head.y + head.s * 26);
  }
  // The support tells the altitude before any number does: a LOW bloom on
  // a grass stem, a MID bloom on a hedgerow mound, a HIGH bloom in a tree
  // canopy on a trunk.
  const R = Math.max(2.5, head.s * 3.2);
  if (b.tier === 'HIGH') {
    ctx.strokeStyle = '#2a1d14'; ctx.lineWidth = Math.max(1.6, base.s * 0.85);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(head.x, head.y + R * 1.1); ctx.stroke();
    ctx.fillStyle = '#155040';
    for (const [ox, oy, rr] of [[0, 1.15, 2.3], [-1.5, 1.7, 1.6], [1.5, 1.65, 1.65], [0, 2.1, 1.7]]) {
      ctx.beginPath(); ctx.arc(head.x + ox * R, head.y + oy * R, R * rr, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(190,215,255,0.4)'; ctx.lineWidth = Math.max(1, R * 0.07);
    ctx.beginPath(); ctx.arc(head.x, head.y + R * 1.05, R * 2.28, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
  } else if (b.tier === 'MID') {
    ctx.strokeStyle = '#274d33'; ctx.lineWidth = Math.max(1.2, base.s * 0.55);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(head.x, head.y + R * 0.8); ctx.stroke();
    ctx.fillStyle = '#1a5c46';
    for (const [ox, oy, rr] of [[0, 1.0, 1.9], [-1.35, 1.45, 1.35], [1.35, 1.4, 1.4]]) {
      ctx.beginPath(); ctx.arc(head.x + ox * R, head.y + oy * R, R * rr, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(190,215,255,0.35)'; ctx.lineWidth = Math.max(1, R * 0.07);
    ctx.beginPath(); ctx.arc(head.x, head.y + R * 0.92, R * 1.88, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
  } else {
    ctx.strokeStyle = '#2e7d4f'; ctx.lineWidth = Math.max(1, base.s * 0.32);
    ctx.beginPath(); ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(base.x + sway * base.s * 0.4, (base.y + head.y) / 2, head.x, head.y);
    ctx.stroke();
    // leaves
    ctx.fillStyle = '#256b45';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(base.x + side * base.s * 1.1, base.y - base.s * 1.2, base.s * 1.15, base.s * 0.42, side * -0.6, 0, TAU);
      ctx.fill();
    }
  }
  if (isTarget) {
    // dashed altitude column from the grass to the bloom head
    ctx.strokeStyle = 'rgba(255,215,106,0.55)'; ctx.lineWidth = 2;
    ctx.setLineDash([6, 7]);
    ctx.beginPath(); ctx.moveTo(head.x, base.y); ctx.lineTo(head.x, head.y); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (b.state === 'bud' || b.state === 'wilted') {
    ctx.fillStyle = b.state === 'wilted' ? '#5c5a66' : '#7a8f6a';
    ctx.beginPath();
    ctx.ellipse(head.x, head.y + (b.state === 'wilted' ? R * 0.5 : 0), R * 0.42, R * 0.72, b.state === 'wilted' ? 0.7 : sway * 0.2, 0, TAU);
    ctx.fill();
    return;
  }
  // open petals
  const glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, R * 2.6);
  glow.addColorStop(0, b.state === 'done' ? 'rgba(255,170,220,0.5)' : 'rgba(255,230,150,0.55)');
  glow.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(head.x, head.y, R * 2.6, 0, TAU); ctx.fill();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + sway * 0.15;
    ctx.save(); ctx.translate(head.x, head.y); ctx.rotate(a);
    ctx.fillStyle = b.species.petal;
    ctx.beginPath(); ctx.ellipse(R * 0.78, 0, R * 0.82, R * 0.4, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,160,0.35)'; ctx.lineWidth = Math.max(0.6, R * 0.05); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = b.species.core;
  ctx.beginPath(); ctx.arc(head.x, head.y, R * 0.42, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(head.x - R * 0.12, head.y - R * 0.12, R * 0.14, 0, TAU); ctx.fill();
  if (b.state === 'done') {
    // gold seed-dots: this bloom is pollinated, readable at a glance
    ctx.fillStyle = '#ffd76a';
    for (let i = 0; i < 5; i++) {
      const a = i * 1.256 + time * 0.8;
      ctx.beginPath();
      ctx.arc(head.x + Math.cos(a) * R * 1.25, head.y + Math.sin(a) * R * 0.7 - R * 0.4, Math.max(1.4, R * 0.13), 0, TAU);
      ctx.fill();
    }
  }
  if (isTarget) {
    // closing timer as an arc around the flower head
    const frac = clamp(st.bloomLeft / st.night.cfg.openSecs, 0, 1);
    ctx.strokeStyle = 'rgba(10,16,36,0.65)'; ctx.lineWidth = Math.max(3, R * 0.22);
    ctx.beginPath(); ctx.arc(head.x, head.y, R * 1.75, 0, TAU); ctx.stroke();
    ctx.strokeStyle = frac < 0.25 ? '#ff7a52' : '#ffd76a';
    ctx.beginPath(); ctx.arc(head.x, head.y, R * 1.75, -Math.PI / 2, -Math.PI / 2 + frac * TAU); ctx.stroke();
    // bouncing chevron above
    const cy = head.y - R * 2.7 + Math.sin(time * 5) * R * 0.22;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.moveTo(head.x - R * 0.55, cy); ctx.lineTo(head.x + R * 0.55, cy); ctx.lineTo(head.x, cy + R * 0.7);
    ctx.closePath(); ctx.fill();
    // canopy chip: tier, altitude, and climb/dive still owed — constant
    // screen size, readable from across the meadow and in a screenshot.
    // Play only: on the title screen it would sit over the title lines.
    if (st.phase !== 'play') return;
    const delta = Math.round(b.h - st.moth.y);
    const arrow = delta > 3 ? `▲ climb ${delta} m` : delta < -3 ? `▼ dive ${-delta} m` : '● level';
    const chip = `${b.tier} ${b.where} · ${Math.round(b.h)} m · ${arrow}`;
    ctx.font = '800 16px system-ui, sans-serif';
    const cw2 = ctx.measureText(chip).width + 26;
    const chipY = cy - 44;
    ctx.fillStyle = 'rgba(6,14,34,0.82)';
    roundRect(ctx, head.x - cw2 / 2, chipY, cw2, 30, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.75)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#ffe9b0'; ctx.textAlign = 'center';
    ctx.fillText(chip, head.x, chipY + 21);
    ctx.textAlign = 'left';
  }
}

function drawLantern(ctx, cam, W, H, l, time) {
  const base = project(cam, W, H, l.x, 0, l.z);
  const top = project(cam, W, H, l.x, l.h, l.z);
  if (!base || !top) return;
  const s = base.s;
  ctx.strokeStyle = '#1c1410'; ctx.lineWidth = Math.max(1.4, s * 0.42);
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(top.x + s * 1.7, top.y + s * 0.25); ctx.stroke();
  const lx = top.x + s * 1.7, ly = top.y + s * 1.5;
  const flick = 0.86 + 0.14 * Math.sin(time * 11 + l.flicker) * Math.sin(time * 5.3 + l.flicker * 2);
  const glowR = Math.max(16, s * 11) * flick;
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, glowR);
  glow.addColorStop(0, 'rgba(255,196,92,0.85)');
  glow.addColorStop(0.35, 'rgba(255,160,60,0.34)');
  glow.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, glowR, 0, TAU); ctx.fill();
  // lantern cage
  const lw = Math.max(6, s * 1.5), lh = Math.max(8, s * 2.1);
  ctx.fillStyle = '#241812';
  ctx.beginPath();
  ctx.moveTo(lx - lw * 0.75, ly - lh * 0.62); ctx.lineTo(lx + lw * 0.75, ly - lh * 0.62);
  ctx.lineTo(lx, ly - lh * 1.05); ctx.closePath(); ctx.fill();
  ctx.fillStyle = `rgba(255,${205 + Math.floor(30 * flick)},110,0.98)`;
  ctx.fillRect(lx - lw / 2, ly - lh / 2, lw, lh);
  ctx.strokeStyle = '#241812'; ctx.lineWidth = Math.max(1, s * 0.16);
  ctx.strokeRect(lx - lw / 2, ly - lh / 2, lw, lh);
  ctx.beginPath(); ctx.moveTo(lx, ly - lh / 2); ctx.lineTo(lx, ly + lh / 2); ctx.stroke();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.ellipse(lx, ly, lw * 0.2, lh * 0.3, 0, 0, TAU); ctx.fill();
}

function drawDew(ctx, cam, W, H, d, time) {
  const p = project(cam, W, H, d.x, d.y + Math.sin(time * 2 + d.x) * 0.7, d.z);
  if (!p) return;
  const R = Math.max(3, p.s * 0.85);
  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.min(46, R * 2.6));
  glow.addColorStop(0, 'rgba(140,210,255,0.6)'); glow.addColorStop(1, 'rgba(140,210,255,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(46, R * 2.6), 0, TAU); ctx.fill();
  ctx.fillStyle = '#bfe6ff';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - R * 1.25);
  ctx.quadraticCurveTo(p.x + R, p.y + R * 0.25, p.x, p.y + R);
  ctx.quadraticCurveTo(p.x - R, p.y + R * 0.25, p.x, p.y - R * 1.25);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(p.x - R * 0.3, p.y + R * 0.15, R * 0.22, 0, TAU); ctx.fill();
}

function drawMoth(ctx, W, H, st, time, cam) {
  const moth = st.moth;
  // ground shadow
  const sh = project(cam, W, H, moth.x, 0.15, moth.z);
  if (sh) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, Math.max(8, sh.s * 2.6), Math.max(3, sh.s * 0.8), 0, 0, TAU);
    ctx.fill();
  }
  const cx = W / 2, cy = H * 0.62;
  const flap = Math.sin(time * (st.phase === 'play' ? 17 : 9));
  const wingLift = flap * 0.55;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(moth.bank * 0.55);
  const S = (H / 720) * 0.82;
  ctx.scale(S, S);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.rotate(-wingLift * 0.5);
    // hindwing
    ctx.fillStyle = '#e8d9b8';
    ctx.beginPath();
    ctx.moveTo(6, 18);
    ctx.bezierCurveTo(58, 26, 96, 58, 88, 92);
    ctx.bezierCurveTo(60, 108, 18, 84, 4, 44);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(122,84,44,0.6)'; ctx.lineWidth = 2.4; ctx.stroke();
    // forewing: broad, cream, banded, with an eyespot
    const wg = ctx.createLinearGradient(0, -30, 150, 40);
    wg.addColorStop(0, '#f7ecd2'); wg.addColorStop(0.6, '#ecd9ae'); wg.addColorStop(1, '#d9bd84');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(4, -16);
    ctx.bezierCurveTo(52, -58, 128, -66, 158, -30);
    ctx.bezierCurveTo(168, 2, 118, 34, 58, 34);
    ctx.bezierCurveTo(26, 34, 8, 12, 4, -16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(122,84,44,0.75)'; ctx.lineWidth = 3; ctx.stroke();
    // bands
    ctx.strokeStyle = 'rgba(146,102,54,0.55)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(38, -34); ctx.quadraticCurveTo(66, 0, 44, 32); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(92, -46); ctx.quadraticCurveTo(116, -6, 96, 30); ctx.stroke();
    // eyespot
    ctx.fillStyle = '#5a3d22';
    ctx.beginPath(); ctx.arc(122, -18, 13, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f2d492';
    ctx.beginPath(); ctx.arc(122, -18, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2e1f12';
    ctx.beginPath(); ctx.arc(122, -18, 4, 0, TAU); ctx.fill();
    // scorch: dark eaten patches grow as wing integrity falls
    const scorch = clamp((100 - st.wing) / 100, 0, 1);
    if (scorch > 0.04) {
      ctx.fillStyle = `rgba(38,24,16,${0.25 + scorch * 0.6})`;
      ctx.beginPath(); ctx.arc(150, -6, 10 + scorch * 30, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(104, 26, 6 + scorch * 18, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // fuzzy body
  const bg = ctx.createLinearGradient(0, -46, 0, 66);
  bg.addColorStop(0, '#a97e4f'); bg.addColorStop(0.5, '#8a6238'); bg.addColorStop(1, '#6e4c2a');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.ellipse(0, 12, 21, 56, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(60,38,18,0.5)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.arc(0, -6 + i * 15, 19 - i * 1.6, 0.25, Math.PI - 0.25); ctx.stroke();
  }
  // pollen dust carried on the body: gold, unmistakable
  if (st.pollen) {
    ctx.fillStyle = '#ffd76a';
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, r = 6 + (i % 5) * 3.4;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.8, -18 + (i % 7) * 11, 2.6, 0, TAU);
      ctx.fill();
    }
  }
  // head, eyes, feathered antennae
  ctx.fillStyle = '#7c5833';
  ctx.beginPath(); ctx.arc(0, -44, 17, 0, TAU); ctx.fill();
  ctx.fillStyle = '#241708';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(side * 9, -48, 5.4, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(side * 9 - 1.6, -50, 1.7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#241708';
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(side * 6, -58);
    ctx.quadraticCurveTo(side * 30, -92, side * 52, -98);
    ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(90,61,34,0.8)';
    for (let i = 1; i <= 6; i++) {
      const t = i / 7;
      const px = side * (6 + 46 * t), py = -58 - 40 * t + 8 * t * t;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + side * 9, py - 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + side * 9, py + 5); ctx.stroke();
    }
  }
  ctx.restore();
}

// ---- HUD ---------------------------------------------------------------
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(6,14,34,0.72)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function drawHud(ctx, W, H, st, time) {
  if (st.phase === 'title') return;
  const moth = st.moth;
  ctx.textAlign = 'left';
  // top-left: night, blooms, chain, score
  panel(ctx, 16, 16, 284, 104);
  ctx.fillStyle = '#ffe9b0';
  // Long night names (Night 5) shrink to fit the panel instead of spilling.
  let labelSize = 19;
  ctx.font = `700 ${labelSize}px system-ui, sans-serif`;
  while (ctx.measureText(st.night.cfg.label.toUpperCase()).width > 252 && labelSize > 13) {
    labelSize -= 1;
    ctx.font = `700 ${labelSize}px system-ui, sans-serif`;
  }
  ctx.fillText(st.night.cfg.label.toUpperCase(), 32, 44);
  ctx.font = '600 17px system-ui, sans-serif'; ctx.fillStyle = '#eaf0ff';
  ctx.fillText(`✿ BLOOMS  ${st.totalDone}/${TOTAL_BLOOMS}`, 32, 72);
  ctx.fillText(`SCORE  ${st.score.toLocaleString('en-US')}`, 32, 98);
  if (st.chain >= 2) {
    ctx.textAlign = 'right';
    ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`CHAIN ×${st.chain}`, 284, 98);
    ctx.textAlign = 'left';
  }
  // top-right: dawn
  panel(ctx, W - 216, 16, 200, 76);
  ctx.fillStyle = '#ffd9a0'; ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('☀ DAWN IN', W - 200, 44);
  ctx.textAlign = 'right'; ctx.font = '800 26px ui-monospace, monospace';
  ctx.fillStyle = st.dawnLeft < 25 ? '#ff8a66' : '#ffffff';
  ctx.fillText(fmtTime(st.dawnLeft), W - 32, 48);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, W - 200, 58, 168, 10, 5); ctx.fill();
  ctx.fillStyle = '#ffb84d';
  roundRect(ctx, W - 200, 58, 168 * clamp(st.dawnLeft / st.night.cfg.dawnSecs, 0, 1), 10, 5); ctx.fill();
  // compass strip
  const cw = 340, cx0 = W / 2 - cw / 2;
  panel(ctx, cx0, 16, cw, 44);
  const hdgDeg = ((moth.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.save();
  roundRect(ctx, cx0 + 6, 20, cw - 12, 36, 8); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -90; d <= 90; d += 15) {
    const deg = Math.round((hdgDeg + d) / 15) * 15;
    const x = W / 2 + (deg - hdgDeg) * 2.1;
    const norm = ((deg % 360) + 360) % 360;
    const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[norm];
    ctx.strokeStyle = 'rgba(234,240,255,0.6)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x, 48); ctx.lineTo(x, label ? 40 : 44); ctx.stroke();
    if (label) {
      ctx.fillStyle = label === 'N' ? '#ffd76a' : '#eaf0ff';
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText(label, x, 38);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 62); ctx.lineTo(W / 2 + 7, 62); ctx.lineTo(W / 2, 52);
  ctx.closePath(); ctx.fill();

  // objective line
  ctx.textAlign = 'center';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(6,14,34,0.6)';
  const ow = ctx.measureText(st.objective).width + 36;
  roundRect(ctx, W / 2 - ow / 2, 70, ow, 34, 10); ctx.fill();
  ctx.fillStyle = '#f4f7ff';
  ctx.fillText(st.objective, W / 2, 93);
  ctx.textAlign = 'left';

  // bottom instrument panel: lit gauges
  const pw = Math.min(880, W - 40), px = W / 2 - pw / 2, py = H - 108;
  panel(ctx, px, py, pw, 92);
  const speedKmh = Math.round(moth.speed * 3.6);
  const gauges = [
    ['ALT', Math.max(0, Math.round(moth.y)) + ' m'],
    ['SPEED', speedKmh + ' km/h'],
    ['HDG', String(Math.round(hdgDeg)).padStart(3, '0') + '°'],
  ];
  gauges.forEach(([label, value], i) => {
    const gx = px + 26 + i * 138;
    ctx.fillStyle = '#9fb6dd'; ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(label, gx, py + 30);
    ctx.fillStyle = '#ffe9b0'; ctx.font = '800 30px ui-monospace, monospace';
    ctx.fillText(value, gx, py + 66);
  });
  // wing integrity bar with wing glyph and percent: never colour alone
  const wx = px + 452;
  ctx.fillStyle = '#9fb6dd'; ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('🪽 WINGS', wx, py + 30);
  ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff';
  ctx.font = '800 20px ui-monospace, monospace';
  ctx.fillText(Math.round(st.wing) + '%', wx + 196, py + 32);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, wx, py + 42, 196, 16, 8); ctx.fill();
  ctx.fillStyle = st.wing < 35 ? '#ff6a4a' : st.wing < 65 ? '#ffb84d' : '#8fe3a8';
  roundRect(ctx, wx, py + 42, 196 * clamp(st.wing / 100, 0, 1), 16, 8); ctx.fill();
  ctx.fillStyle = '#cfe0ff'; ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(st.danger > 0.25 ? '⚠ LANTERN BURN' : 'dew drops mend wings', wx, py + 78);
  // pollen + target
  const tx = px + 676;
  ctx.fillStyle = '#9fb6dd'; ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('POLLEN', tx, py + 30);
  ctx.fillStyle = st.pollen ? '#ffd76a' : 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.arc(tx + 12, py + 54, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(st.pollen ? 'CARRYING' : 'EMPTY', tx + 30, py + 61);
  if (st.target) {
    const dist = Math.round(Math.hypot(st.target.x - moth.x, st.target.z - moth.z));
    const delta = Math.round(st.target.h - moth.y);
    const arrow = delta > 3 ? `▲${delta}m` : delta < -3 ? `▼${-delta}m` : '● level';
    const tierText = `${st.target.tier} ${Math.round(st.target.h)}m ${arrow}`;
    ctx.fillStyle = '#ffe9b0'; ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(tierText, tx, py + 82);
    ctx.fillStyle = '#cfe0ff'; ctx.font = '600 14px system-ui, sans-serif';
    const tw = ctx.measureText(tierText + '  ').width;
    ctx.fillText(`· ${dist}m · ${Math.ceil(st.bloomLeft)}s`, tx + tw, py + 82);
  }
  // bearing arrow to target, above the moth
  if (st.target && st.phase === 'play') {
    const want = Math.atan2(st.target.x - moth.x, st.target.z - moth.z);
    let rel = want - moth.heading;
    while (rel > Math.PI) rel -= TAU;
    while (rel < -Math.PI) rel += TAU;
    ctx.save();
    ctx.translate(W / 2, H * 0.62 - 150 * (H / 720));
    ctx.rotate(rel);
    ctx.fillStyle = 'rgba(255,215,106,0.95)';
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(11, 8); ctx.lineTo(0, 2); ctx.lineTo(-11, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawTitle(ctx, W, H, st, time) {
  ctx.fillStyle = 'rgba(4,8,26,0.20)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '900 96px Georgia, serif';
  ctx.shadowColor = 'rgba(255,200,90,0.65)'; ctx.shadowBlur = 34;
  ctx.fillStyle = '#fff3d6';
  ctx.fillText('MOTHLIGHT', W / 2, H * 0.24);
  ctx.shadowBlur = 0;
  ctx.font = '600 27px system-ui, sans-serif'; ctx.fillStyle = '#ffe9b0';
  ctx.fillText('Pollinate 60 night blooms across 5 nights — before the lanterns burn your wings', W / 2, H * 0.24 + 48);
  ctx.font = '500 20px system-ui, sans-serif'; ctx.fillStyle = '#dbe7ff';
  ctx.fillText('Blooms open low in the meadow, mid in the hedgerow, high in the tree canopy — never twice at one height.', W / 2, H * 0.24 + 84);
  ctx.fillText('Climb and dive to each bloom before it closes. Lantern light pulls and scorches; dew mends; land each night.', W / 2, H * 0.24 + 114);
  ctx.fillStyle = 'rgba(4,10,28,0.66)';
  roundRect(ctx, W / 2 - 330, H * 0.9 - 36, 660, 88, 16); ctx.fill();
  const blink = 0.75 + 0.25 * Math.sin(time * 3.4);
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillStyle = `rgba(255,215,106,${blink})`;
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', W / 2, H * 0.9);
  ctx.font = '500 18px system-ui, sans-serif'; ctx.fillStyle = '#b9cbe8';
  ctx.fillText('← → bank · ↑ ↓ climb / dive · W/S flap / glide · mouse steers · SHIFT flutter · P pause · M mute', W / 2, H * 0.9 + 34);
  ctx.textAlign = 'left';
}

function drawEnd(ctx, W, H, st) {
  ctx.fillStyle = 'rgba(4,8,26,0.52)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  const titles = {
    nightdone: `NIGHT ${st.nightIndex + 1} POLLINATED`,
    win: 'THE GARDEN IS AWAKE',
    lose: st.loseReason || 'DAWN CAME FIRST',
  };
  ctx.font = '900 58px Georgia, serif'; ctx.fillStyle = '#fff3d6';
  ctx.fillText(titles[st.phase], W / 2, H * 0.34);
  ctx.font = '600 24px system-ui, sans-serif'; ctx.fillStyle = '#dbe7ff';
  const lines = st.phase === 'win'
    ? [`All ${TOTAL_BLOOMS} blooms pollinated · best chain ×${st.bestChain}`,
       `Score ${st.score.toLocaleString('en-US')} · wings ${Math.round(st.wing)}% intact`]
    : st.phase === 'nightdone'
      ? [`${st.totalDone}/${TOTAL_BLOOMS} blooms · best chain ×${st.bestChain} · score ${st.score.toLocaleString('en-US')}`,
         'Wings mended on the strip. The next night is brighter — and hungrier.']
      : [`${st.totalDone}/${TOTAL_BLOOMS} blooms pollinated · best chain ×${st.bestChain}`,
         `Score ${st.score.toLocaleString('en-US')}`];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, H * 0.34 + 52 + i * 36));
  ctx.font = '800 24px system-ui, sans-serif'; ctx.fillStyle = '#ffd76a';
  ctx.fillText(st.phase === 'nightdone' ? 'PRESS ENTER FOR THE NEXT NIGHT' : 'PRESS ENTER TO FLY AGAIN', W / 2, H * 0.72);
  ctx.textAlign = 'left';
}
