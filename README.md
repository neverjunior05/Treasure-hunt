# 🗺️ Proximity Treasure Hunt

A canvas-based treasure-hunting game built with **React + Vite + Tailwind CSS**.
Sweep a magnifier across the map, follow the **hot/cold** proximity clues, and
dig up hidden treasure before the clock runs out.

---

## ✨ Features

- **Hidden targets** — 5 treasures are buried at random positions on a
  parchment-style canvas map and stay invisible until discovered.
- **Hot / cold hints** — a live "proximity compass" reads your distance to the
  nearest unfound treasure and reports one of six states:
  `Freezing 🥶 → Cold ❄️ → Warm 🌤️ → Hot 🔥 → Burning 🌋 → BOILING 💥`.
  The meter and the radar rings around your cursor shift colour and pulse
  faster as you close in.
- **Radar feedback** — expanding pulse rings intensify near a target, and a
  faint shimmer teases the buried spot when you're right on top of it.
- **Celebration on find** — clicking/tapping a treasure's location triggers a
  60-particle confetti burst (with emoji sparks), a screen shake, and a toast
  naming the recovered relic.
- **Win screen** — recover all 5 treasures to see your finish time and replay.

---

## 🎮 How to Play

1. From the intro screen, click **Start the Hunt**.
2. Move your cursor (or finger) across the map — a magnifier follows it.
3. Watch the proximity compass at the top: **cold = far, boiling = on target**.
4. When the compass reads `Burning` / `BOILING`, **click** where you think the
   treasure is to dig it up.
5. Find all five to win. You can **Restart** at any time.

> Tip: the warmer the compass, the closer your dig spot needs to be.

---

## 🧱 Tech Stack

| Layer        | Tooling                              |
| ------------ | ------------------------------------ |
| Framework    | React 19                             |
| Build tool   | Vite 7                               |
| Styling      | Tailwind CSS v4 (`@tailwindcss/vite`)|

The game itself renders with the native **Canvas 2D API** inside a single-file
`App.tsx`:

- A `requestAnimationFrame` game loop drives rendering and proximity updates.
- `ResizeObserver` keeps the canvas crisp on any screen size (DPR-aware).
- Pointer events (`pointermove` / `pointerdown`) support both mouse and touch.
- Game state lives in a `useRef` for the hot render loop, while React state
  drives the HUD (found count, timer, heat meter, overlays).

---

## 🚀 Getting Started

```bash
# install dependencies
npm install

# start the dev server
npm run dev

# produce a production build (single-file HTML)
npm run build

# preview the production build
npm run preview
```

After building, the playable game is emitted as a single self-contained
`dist/index.html`.

---

## 📁 Project Structure

```
.
├── index.html            # entry HTML (page title, root node)
├── vite.config.ts        # Vite + Tailwind + single-file build config
├── src/
│   ├── App.tsx           # entire game: UI, canvas renderer, game loop
│   ├── main.tsx          # React bootstrap
│   ├── index.css         # Tailwind import
│   └── utils/cn.ts       # className merge helper (clsx + tailwind-merge)
└── README.md
```

---

## 🛠️ Customising

- **Treasure count & types** — edit the `TREASURE_DEFS` array in `src/App.tsx`.
- **Difficulty** — adjust the dig radius (`Math.max(26, ...)` inside `tryFind`)
  and the heat falloff in `heatLevel()` (lower `0.55` = treasures are "hotter"
  from further away, making them easier to find).
- **Look & feel** — tweak the `HEAT_STOPS` labels/colours or the background
  gradient in `drawScene()`.

Enjoy the hunt! 🏴‍☠️
