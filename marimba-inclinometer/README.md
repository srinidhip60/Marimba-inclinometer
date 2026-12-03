# MARIMBA INCLINOMETER

> *Balance the rhythm. Master the rails.*

**MARIMBA INCLINOMETER** is an acoustic physics and timing puzzle game set inside a midnight percussion amphitheater. Coordinate switchback marimba rail inclinations, distribute **Teal (+)** and **Gold (−)** charged nodes without triggering same-charge collisions or weight overloads, and synchronize your adjustments with animated off-beat acoustic dampeners across five handcrafted stages.

---

## Key Features

- **Five Handcrafted Acoustic Levels**: Progress from *Beginner Balance* to the *Grand Amphitheater*, each introducing steeper switchback geometry, heavier node networks, tighter capacities, and syncopated dampener rhythms.
- **Physics-Driven Load Balancing & Torque Stabilization**: Real-time rail lever torque, effective slope stress, and global structural stability simulation (`balancing.js` & `rails.js`).
- **Charged Node Polarity & Collision Rules**: Drag-and-drop or keyboard-navigate **Positive (`+` Teal)** and **Negative (`−` Gold)** nodes across connected rails; identical charges are blocked from sharing the same rail (`nodes.js`).
- **Off-Beat Acoustic Dampener Timing**: `deltaTime`-driven beat indicator (`rhythm.js`) requiring inclinometer tilts inside glowing off-beat windows with real-time precision feedback (`PERFECT` / `EARLY` / `LATE`) and rhythm accuracy scoring.
- **Procedural Web Audio Engine**: Original synthesized rosewood marimba SFX (9 distinct gameplay and UI cues) paired with an original D-minor pentatonic ambient soundtrack (`audio.js`), Master/Music/SFX volume sliders, quick Mute toggle, autoplay-compliant gesture unlock, and `localStorage` persistence.
- **Complete Progression & Polished HUD**: Live balance bar, stability gauge, node counter, rhythm meter, inclinometer angle readout, animated score counter, restart/menu confirmations, sustained-overload Game Over recovery, star ratings, and automatic `localStorage` save states.

---

## Five-Level Campaign Overview

| Level | Name | Difficulty | Architecture & Challenge |
| --- | --- | --- | --- |
| **01** | **Beginner Balance** | Easy | 3 connected rails, 2 charged nodes (`+1`, `−1`), slow `76 BPM` large timing windows (`0.48s`). Learn node placement, torque centering, and basic tilts. |
| **02** | **Steep Switchbacks** | Easy–Medium | 4 steep switchback rails, 3 charged nodes, uneven capacities, and `88 BPM` rhythm (`0.38s`) testing slope load management. |
| **03** | **Charged Node Challenge** | Medium | 5 connected rails, 5 mixed nodes (`3+ / 2−`), strict `98 BPM` (`0.34s`) timing, demanding conflict-free multi-rail node rearrangement. |
| **04** | **Acoustic Timing** | Hard | 5 rails, 6 charged nodes, faster `112 BPM` syncopated dampeners, narrow `0.28s` rejection window, minimum `70%` rhythm accuracy & `82%` stability. |
| **05** | **Grand Amphitheater** | Expert | 5 rails, 8 charged nodes (`4+ / 4−`), strict `4.8–7.4` capacities, rapid `124 BPM` syncopation (`0.24s`), `>= 95%` balance, `>= 80%` stability, `>= 75%` accuracy, held `3.0s` for finale victory. |

---

## Controls

### Mouse & Touch Pointer
- **Drag Node**: Click and drag a charged node along its rail or onto another valid rail.
- **Click Rail**: With a node selected, click a highlighted target rail to move it there.
- **Inclinometer Dial**: Click and drag left/right on the bottom golden inclinometer gauge.
- **Mouse Wheel**: Scroll over the stage canvas to tilt rails incrementally.

### Keyboard Shortcuts
- **`A` / `D` or `ArrowLeft` / `ArrowRight`**: Tilt inclinometer pitch left / right.
- **`Tab` or `1`–`9`**: Cycle or select charged nodes directly.
- **`Q` / `E` (or `[` / `]`)**: Nudge selected node left / right along its current rail.
- **`W` / `S` or `ArrowUp` / `ArrowDown`**: Move selected node up / down between connected rails.
- **`Enter` / `Space`**: Dismiss level intro dialog.
- **`P` / `Escape`**: Pause / Resume gameplay (or dismiss confirmation dialogs).
- **`R`**: Quick restart current level.

---

## Technology Stack

- **HTML5 Canvas 2D**: 16:9 logical (`1280x720`) DPR-scaled renderer with static layer caching, particle atmosphere, marimba slats, nodes, dampener pulse ring, and celebration effects.
- **Vanilla JavaScript (ES6+ Modules via IIFE/UMD)**: Zero external runtime dependencies (`config.js`, `rails.js`, `nodes.js`, `entities.js`, `levels.js`, `state.js`, `audio.js`, `environment.js`, `inclinometer.js`, `balancing.js`, `rhythm.js`, `game.js`, `main.js`).
- **CSS3**: Responsive midnight-navy (`#070d1a`), teal (`#2dd4bf`), and soft gold (`#e6c27a`) glassmorphism UI with smooth progress indicators and transitions.
- **Web Audio API & Web Storage (`localStorage`)**: Self-contained synthesized sound/music and persistent save data (`marimba_inclinometer_progress_v1`, `marimba_inclinometer_audio_v1`).

---

## Project Structure

```text
marimba-inclinometer/
├── index.html              # Game viewport, HUD, overlays, screens, and module scripts
├── README.md               # Project documentation
├── css/
│   └── style.css           # Midnight navy, teal & gold visual theme and responsive layout
└── js/
    ├── config.js           # Palette, physics constants, rhythm defaults, storage keys
    ├── rails.js            # Switchback marimba rail geometry and Canvas rendering
    ├── nodes.js            # Charged nodes, drag/keyboard movement, collision validation
    ├── entities.js         # Collision snapshot manager
    ├── levels.js           # Levels 1–5 configurations and LevelManager
    ├── state.js            # PlayerState (localStorage persistence), ScoringSystem, Completion
    ├── audio.js            # Procedural Web Audio SFX, ambient soundtrack & preferences
    ├── environment.js      # Amphitheater architecture, offscreen cache & lighting effects
    ├── inclinometer.js     # Interactive pitch dial physics and rendering
    ├── balancing.js        # Torque calculation, overload detection & stability metrics
    ├── rhythm.js           # deltaTime acoustic dampener engine and timing window indicator
    ├── game.js             # Main loop, input orchestration, DOM sync & state transitions
    └── main.js             # DOMContentLoaded bootstrap
```

---

## Installation & Running Locally

Because **MARIMBA INCLINOMETER** uses clean vanilla HTML/CSS/JS with no build step or package manager dependencies, you can run it immediately using any local static HTTP server:

### Option 1 — Python 3
```bash
cd marimba-inclinometer
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.

### Option 2 — Node.js (`serve`)
```bash
cd marimba-inclinometer
npx serve -p 8080
```
Then open `http://localhost:8080`.

### Option 3 — VS Code Live Server
Open the `marimba-inclinometer` folder in VS Code, right-click `index.html`, and choose **Open with Live Server**.

---

## Credits

- **Concept, Game Design, Canvas 2D Engine, Physics Simulation & Procedural Audio**: Marimba Inclinometer Studio Team
- **Audio & Music**: 100% original procedural Web Audio API marimba synthesis (zero external copyrighted audio)
