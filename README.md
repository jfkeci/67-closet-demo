# 67-closet-demo

An interactive 3D model of a DIY hallway closet, built with [67js](https://67js.codepawl.com).

**Live:** https://jfkeci.github.io/67-closet-demo/

The closet fills a niche 156 cm wide, 250 cm high and 65 cm deep. It has no doors and no side
panels: shelves rest on wooden cleats screwed into the side walls, one divider splits shoes from
clothes, and two curtains hang from a ceiling track.

Drag to turn, scroll or pinch to zoom. The buttons open the curtains and move shoes, slippers,
jackets and hoodies in and out. "Cut list" shows every board to cut.

## Run locally

The site is plain static files, so any static server works. With Node 20.19+:

```sh
npm start        # http://127.0.0.1:6768
npm run lan      # also reachable from other devices on the local network; prints the address
```

Development:

```sh
npm install      # only needed for the commands below
npm test         # checks the design: fits the niche, no overlaps, capacity
npm run shot     # PNG screenshots into shots/ (needs Google Chrome)
npm run vendor   # refresh vendor/67js/ from node_modules after updating 67js
```

## Layout

- `index.html`: the page, its controls and the import map.
- `src/design.js`: every dimension in cm, and the boards, item slots and cut list derived from them.
- `src/geometry.js`: mesh helpers (blocks, bars, extruded profiles).
- `src/animation.js`: curtain folding and item in/out motion as pure functions.
- `src/scene.js`: turns the design into 67js parts.
- `src/main.js`: renderer, camera, controls.
- `vendor/67js/`: the 67js build files the page loads (MIT, see its `LICENSE`).
