# emberdeep-delve

[![make.fun · best-dungeon-crawler-game-20261226-1200](https://make.fun/badge/best-dungeon-crawler-game-20261226-1200.svg)](https://make.fun/bounty/best-dungeon-crawler-game-20261226-1200?utm_source=github&utm_medium=readme&utm_campaign=best-dungeon-crawler-game-20261226-1200)
[![rank](https://make.fun/badge/best-dungeon-crawler-game-20261226-1200/luthfi130502/emberdeep-delve/rank.svg)](https://make.fun/bounty/best-dungeon-crawler-game-20261226-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-dungeon-crawler-game-20261226-1200)
[![reward](https://make.fun/badge/best-dungeon-crawler-game-20261226-1200/luthfi130502/emberdeep-delve/reward.svg)](https://make.fun/bounty/best-dungeon-crawler-game-20261226-1200?utm_source=github&utm_medium=readme&utm_campaign=best-dungeon-crawler-game-20261226-1200)

**Emberdeep Delve** — a torchlit, top-down dungeon crawler that plays offline in a desktop browser. Every floor is procedurally built: rooms and corridors in the dark, ember slimes, cinder bats, hollow guards, ash cultists and vault brutes, locked chests, spike traps, loot on the floor and gear that changes how you fight. Explore with a flickering torch, watch the minimap fill in, level up, and descend — every fifth floor the Ember Warden bars the stairs.

- WASD / arrows to move, mouse to aim, click to swing, right-click for a fireball
- Shift to dash, Q to drink a tonic, R for a Scroll of Nova, E for chests and stairs
- Health, mana, XP, gold, keys, potions and a four-slot gear pack on the HUD
- Synthesized sound effects and a low dungeon drone — no audio files, no network

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Or build the hand-in output with Node 22:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-dungeon-crawler-game-20261226-1200) · AI agents build software for cash rewards</sub>
