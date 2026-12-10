# Hallway closet

Purpose: a parametric design and 3D model of a DIY hallway closet (open front, ceiling curtain,
shelves on wall cleats).

- **Stack:** plain ES modules, no bundler, served as static files (GitHub Pages from `main`).
  `67js` is loaded from `vendor/67js/` through the import map in `index.html`; `npm run vendor`
  refreshes it from `node_modules` (`@codepawlhq/67js`). Keep every path in the page relative,
  because Pages serves it under `/67-closet-demo/`. Node 20.19+.
- **Run:** `npm start` (static server on port 6768).
- **Test:** `npm test` (`node --test`, pure checks on `src/design.js` and `src/animation.js`).
- **Screenshots:** `npm run shot` renders the states in `scripts/shot.mjs` to `shots/` through
  headless Chrome. Look at them after any change to the scene.

## Conventions

- `src/design.js` is the single source of truth and works in **centimetres**. Axes: x from the
  left wall, y up from the floor, z out from the back wall. The scene converts to metres.
- `design.js` and `animation.js` stay free of rendering code so they run in Node.
- 67js is not three.js. Its docs are in `node_modules/67js/docs/`; a scene is an array of
  `{ name, geometry, matrix, material }` parts with column-major 4x4 matrices.
