# Keyboard Game (`projects/keyboard`)

## Overview
- A browser-based falling-character and word typing game.
- Characters and words fall through the sky; the player types the matching keys or words to destroy them before they reach the bottom.

## Technology & Hosting
- **Zero-build static stack**: Vanilla HTML5, CSS3, and ES Modules (`<script type="module">`).
- **Hosting**: Directly hostable on GitHub Pages under `/home/hunter/WorkDir/git/rumca-js.github.io/projects/keyboard`.
- **Rendering**: Hybrid approach — HTML5 `<canvas>` for 60fps falling targets, spawn/destroy particle animations, and panning backgrounds; HTML/CSS for menus, HUD, and overlays.
- **Audio**: Web Audio API for synthesized sound effects (key hit, destroy, miss, level complete) with optional custom audio file overrides in `assets/sounds/`.
- **Persistence**: `localStorage` for unlocked levels, high scores, and best accuracy (with an option to unlock all levels for practice).

## Directory Structure
```text
keyboard/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── engine/          # game loop, input handler, audio, canvas renderer
│   ├── levels/          # declarative level definitions & procedural/SVG backgrounds
│   └── main.js          # entry point, UI & state management
├── assets/
│   ├── images/          # panoramic wallpapers & SVG backgrounds
│   └── sounds/          # optional custom sound effects
└── markdown/
    ├── PROJECT.md       # project overview, architecture, and rules
    └── LEVELS.md        # level progression, character/word sets, and themes
```

## Core Gameplay & Rules
- **Start & Options**:
  - `Start Game` button, level selector, and configurable options (difficulty preset: Easy / Medium / Hard, fall speed multiplier, case sensitivity, sound toggle).
- **Typing & Targeting**:
  - **Single characters**: Pressing a key destroys the lowest matching character on screen.
  - **Words**: Auto-locks onto the lowest word matching the first typed letter; subsequent keys complete that word (`Esc` or `Backspace` can unlock/clear if needed).
  - **Misses**: Wrong keystrokes play a subtle miss sound and reduce accuracy.
- **Lives / Fail Condition**:
  - Player starts each level with a set number of lives (e.g., 5).
  - A character or word reaching the bottom costs 1 life; 0 lives triggers Game Over with a retry option.
- **Play Loop & HUD**:
  - Live display of destroyed count, remaining count, accuracy percentage, current score/combo, and remaining lives.
  - Levels complete once the target number of characters/words is destroyed.

## Animations & Backgrounds
- **Dynamic targets (no per-character files)**: Characters and words are rendered dynamically in JS/Canvas using reusable target shapes/skins (e.g., bubbles, meteors, lanterns, neon chips), supporting arbitrary word lengths and live per-letter typing highlights.
- **Spawn animations**: Targets can enter from screen borders or fade/drop in from the sky.
- **Destroy animations**: Particle bursts, flash, and sound effects on destruction.
- **Extensible Levels & Scrolling**:
  - Levels are defined declaratively (targets, spawn rate, fall speed, target count, background config, and theme) so new levels can be added without modifying engine code.
  - Backgrounds use SVG files in `assets/images/` for crisp panoramic scenery, raster/remote wallpapers, or procedural JS canvas overlays (rain, stars, leaves, matrix rain).
  - Wide panoramic wallpapers pan smoothly (e.g., left-to-right) across the duration of a level to simulate scene movement.

## Levels
- Defined in [LEVELS.md](file:///home/hunter/WorkDir/git/rumca-js.github.io/projects/keyboard/markdown/LEVELS.md) with at least 10 distinct levels, each with its own visual theme and typing focus.
