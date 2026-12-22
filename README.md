# Hammer till dawn

A small browser game for phone and computer. **[Play it here](https://ericeidel.github.io/hammer-till-dawn/)**

![A dwarf paladin in a town square at dusk, with shadow creatures behind him](preview.jpg)

Shadow creatures are eating the fires in the town square. Keep at least one burning until the sun comes up.

- **Hold** to run, **let go** to slam. On a keyboard: WASD or the arrow keys to run, Space to slam.
- The longer you wait between slams, the bigger the next one.
- Catch several at once: five together score five times as much as five one by one.
- Slam beside a dead fire to light it again.

## Running it yourself

There is nothing to build. Serve the folder with any static web server and open it, for example `npx serve`.

- `js/game.js`: the game. The difficulty settings are in `RULES`, near the top.
- `js/town.js`: the town and its props, built from code.
- `assets/hero.glb`: the rigged dwarf (31 bones; idle, walk, run, strike and cheer), ready for a game engine.

Drawn with [three.js](https://threejs.org). The fonts are Grenze and Grenze Gotisch.
