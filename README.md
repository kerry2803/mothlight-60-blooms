# MOTHLIGHT — pollinate 60 night blooms across 5 nights before the lanterns burn your wings

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/kerry2803/mothlight-60-blooms/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/kerry2803/mothlight-60-blooms/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

You are a moth, and the night garden only wakes if you work it. Sixty
blooms — Moonflower, Evening Primrose, Night Phlox, Jasmine, Tuberose and
Four O'Clock — open one at a time across five nights, and never twice at
the same height: low in the meadow grass (4–6 m), mid in the hedgerow
(14–18 m), high in the tree canopy (26–32 m). Every leg is a climb or a
dive, and the touch window is tight — within 7 m across and 3.2 m of the
bloom's altitude, or you have flown past it, not to it. Touch an open
bloom and your body loads with gold pollen; reach the next bloom before
it closes and it is pollinated, your chain grows, and you leave loaded
again. Miss the closing and the chain breaks. The garden's lanterns are
the enemy: their light has gravity, dragging you off your line, and up
close it scorches your wings — and wing integrity is your score
multiplier, so clean flying pays.

## The chain and the light

- **Pollination chain.** Every bloom you pollinate in an unbroken run raises
  the chain multiplier (×2, ×3, ×4…); each link chimes one note higher. A
  bloom that closes before you arrive wilts grey and breaks the chain.
- **Lantern gravity.** Dashed amber circles on the grass mark each lantern's
  pull; the solid ember circle inside is where wings burn. Lanterns are
  planted beside your route legs, so the temptation sits exactly where you
  want to fly. Watch the streaks of light reaching for your wings and the
  **WINGS %** instrument.
- **Dew and dawn.** Blue dew drops over the river mend 16% of your wings.
  Each night ends at dawn whether the garden is awake or not.
- **Canopy altitude.** The bloom's support tells its height before any
  number does — grass stem, hedgerow mound or tree canopy — and a chip
  over the target states the tier, its altitude and the climb or dive
  still owed (`HIGH tree canopy · 29 m · ▲ climb 18 m`). Consecutive
  blooms never share a tier, so altitude is a decision on every leg:
  dive to the meadow and the lanterns' burn rings are overhead, climb to
  the canopy and the later nights' taller lantern posts are waiting.
- **The campaign: 5 nights × 12 = 60 blooms.** Lanterns escalate every
  night — 5, 8, 11, 14, then 17 — with a stronger pull, taller posts
  (10–13 m up to 17–26 m, so the high canopy stops being a safe escape),
  crosswind gusts and blooms that stay open 30, 26, 22, 19, then 16 s.
  Night 1 First Bloom, Night 2 Lantern Row, Night 3 The Bright Garden,
  Night 4 High Canopy, Night 5 The Brightest Night. After each night's
  twelfth bloom, land low and slow on the moonlit meadow strip to rest
  and mend before the next night.

## Controls

Arrow keys bank, climb and dive · A/D bank · W/S flap faster / glide slower ·
SHIFT flutter boost · mouse steers, hold click to flutter · P pause ·
R restart · M mute. Sound is procedural WebAudio (wing hum, chain chimes,
lantern crackle) and starts on your first key press.

The chase view keeps the moth in frame over a recognisable meadow — river,
hedgerow trees, mown patches and the moonlit strip ahead — with lit
instruments for altitude, speed and heading, a compass strip, dawn timer,
wing integrity, pollen state and the next bloom's canopy tier, altitude,
climb-or-dive delta, distance and closing countdown.

## Run it

Static files, no network, no build step: serve `game/` with any static server
(`node serve.ts`, then open the printed address) or open it through the
make.fun hand-in: `MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` and
`screenshots/` to `out/` and writes `out/dossier.json`.

Deterministic scenes for screenshots: `?shot=cover|chain|lantern|strip&seed=7`.
Self-checks: `?autotest=1` runs fixed-step simulation checks in the page
(5×12=60 scale, lantern escalation, LOW/MID/HIGH canopy bands and tier
changes, the wrong-altitude touch gate, chain, lantern pull, wing burn,
wilting, dew, strip landing, final-night win).

Source layout: `game/src/world.js` (seeded 5-night garden, 60 blooms,
canopy tiers),
`render.js` (canvas chase view, moth, HUD instruments), `audio.js`
(procedural sound), `game.js` (flight, pollination chain, lantern gravity,
shot poses, autotest).
