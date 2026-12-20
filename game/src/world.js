// MOTHLIGHT world: five nights, twelve blooms a night, sixty in all.
// Blooms open at three real canopy altitudes — low meadow, mid hedgerow,
// high tree canopy — and consecutive blooms never share a tier, so every
// leg of the route is a climb-or-dive decision, not a cruise.
// Everything is seeded, so ?seed=7 always grows the same meadow.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SPECIES = [
  { name: 'Moonflower', petal: '#f4f1ff', core: '#ffd76a' },
  { name: 'Evening Primrose', petal: '#ffe27a', core: '#ff9d3c' },
  { name: 'Night Phlox', petal: '#ff9ecb', core: '#fff3b0' },
  { name: 'Jasmine', petal: '#ffffff', core: '#ffb84d' },
  { name: 'Tuberose', petal: '#e8ffe9', core: '#ffd76a' },
  { name: 'Four O’Clock', petal: '#c39bff', core: '#ffe27a' },
];

// The real scale of the campaign, in numbers the HUD and title both state.
// Lanterns escalate every night: more of them, a stronger pull, taller
// posts (so the high canopy stops being a safe escape), tighter timers.
export const NIGHTS = [
  { label: 'Night 1 · First Bloom', blooms: 12, lanterns: 5, openSecs: 30, dawnSecs: 175, pull: 7.5, gust: 0, lampH: [10, 13] },
  { label: 'Night 2 · Lantern Row', blooms: 12, lanterns: 8, openSecs: 26, dawnSecs: 165, pull: 9, gust: 1.6, lampH: [11, 15] },
  { label: 'Night 3 · The Bright Garden', blooms: 12, lanterns: 11, openSecs: 22, dawnSecs: 155, pull: 10.5, gust: 2.6, lampH: [13, 18] },
  { label: 'Night 4 · High Canopy', blooms: 12, lanterns: 14, openSecs: 19, dawnSecs: 148, pull: 12, gust: 3.4, lampH: [15, 22] },
  { label: 'Night 5 · The Brightest Night', blooms: 12, lanterns: 17, openSecs: 16, dawnSecs: 142, pull: 13.5, gust: 4.2, lampH: [17, 26] },
];
export const TOTAL_BLOOMS = NIGHTS.reduce((s, n) => s + n.blooms, 0); // 60

// Canopy tiers: where a bloom actually opens. The bands are far apart
// (a low bloom and a high bloom differ by ~24 m) and the touch tolerance
// is tight, so flying at the wrong altitude simply does not count.
export const CANOPY = [
  { tier: 'LOW', where: 'meadow', min: 4, max: 6.5 },
  { tier: 'MID', where: 'hedgerow', min: 14, max: 18 },
  { tier: 'HIGH', where: 'tree canopy', min: 26, max: 32 },
];
// Touch window: within 7 m horizontally AND 3.2 m of the bloom's altitude.
export const TOUCH = { radius: 7, altitude: 3.2 };

// The moonlit meadow strip: where a moth rests between nights.
export const STRIP = { x: 0, z: -330, heading: 0, length: 150, width: 26 };

export function makeNight(seed, nightIndex) {
  const cfg = NIGHTS[nightIndex];
  const rand = rng(seed * 1000 + nightIndex * 77 + 13);
  const blooms = [];
  // A winding pollination route across the meadow: each next bloom is a real
  // flight from the last, never a hop, so the closing timer always bites.
  let x = -40 + rand() * 80, z = -210;
  let heading = (rand() - 0.5) * 0.8;
  // Canopy sequence: first bloom low (the lesson starts at the grass),
  // then every next bloom is a different tier from the one before, so
  // each leg forces a real climb or dive of 8–28 m.
  let prevTier = 0;
  for (let i = 0; i < cfg.blooms + 6; i++) { // spares replace wilted blooms
    const tierIndex = i === 0 ? 0 : (prevTier + 1 + Math.floor(rand() * 2)) % CANOPY.length;
    prevTier = tierIndex;
    const canopy = CANOPY[tierIndex];
    blooms.push({
      id: i, x, z,
      h: canopy.min + rand() * (canopy.max - canopy.min),
      tier: canopy.tier, where: canopy.where,
      species: SPECIES[(i + nightIndex * 2) % SPECIES.length],
      state: 'bud', // bud | open | done | wilted
      sway: rand() * Math.PI * 2,
    });
    heading += (rand() - 0.5) * 1.5;
    heading = Math.max(-1.15, Math.min(1.15, heading));
    const leg = 105 + rand() * 70;
    x += Math.sin(heading) * leg;
    z += Math.cos(heading) * leg;
    if (x > 300) { x = 300 - rand() * 60; heading = -0.7; }
    if (x < -300) { x = -300 + rand() * 60; heading = 0.7; }
    if (z > 320) { z = 320 - rand() * 80; heading += Math.PI * 0.85; }
  }
  // Lanterns: half planted beside the route legs (the temptation sits exactly
  // where you want to fly), half scattered through the garden.
  const lanterns = [];
  for (let i = 0; i < cfg.lanterns; i++) {
    let lx, lz;
    if (i % 2 === 0 && blooms[i + 1]) {
      const a = blooms[i], b = blooms[i + 1];
      const t = 0.35 + rand() * 0.3;
      lx = a.x + (b.x - a.x) * t + (rand() - 0.5) * 46;
      lz = a.z + (b.z - a.z) * t + (rand() - 0.5) * 46;
    } else {
      lx = (rand() - 0.5) * 560;
      lz = -260 + rand() * 560;
    }
    lanterns.push({
      x: lx, z: lz,
      h: cfg.lampH[0] + rand() * (cfg.lampH[1] - cfg.lampH[0]),
      flicker: rand() * 9,
    });
  }
  // Dew drops over the river mend scorched wings.
  const dew = [];
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    dew.push({ x: riverX(t) + (rand() - 0.5) * 24, z: -340 + t * 700, y: 9 + rand() * 7, taken: false });
  }
  // Trees and hedgerows: the recognisable terrain under the chase camera.
  const trees = [];
  for (let i = 0; i < 130; i++) {
    const tx = (rand() - 0.5) * 900, tz = -420 + rand() * 900;
    if (Math.abs(tx - STRIP.x) < 34 && Math.abs(tz - STRIP.z) < 110) continue;
    trees.push({ x: tx, z: tz, h: 10 + rand() * 11, r: 4 + rand() * 4.5, tone: rand() });
  }
  return { cfg, blooms, lanterns, dew, trees };
}

// The river bends through the meadow; t runs south (0) to north (1).
export function riverX(t) {
  return Math.sin(t * 4.4 - 0.6) * 150 - 60;
}
