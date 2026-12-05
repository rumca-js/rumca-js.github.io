# Levels Design

The game includes at least **10 distinct levels**, progressing from home-row single keys to full words, numbers, and symbols. Each level has its own visual look, background style, and optional panoramic scroll.

Levels are defined declaratively so new levels can be added by appending a config entry and optional background asset.

| # | Level Name | Typing Focus | Target Type | Target Count | Look & Feel / Background | Scroll / Motion |
|---|---|---|---|---|---|---|
| 1 | **Dawn Meadow** | Home row (`a s d f j k l ;`) | Single chars | 25 | Soft sunrise sky, drifting clouds, green hills (SVG) | Gentle left-to-right cloud & meadow pan |
| 2 | **Breezy Coast** | Top row (`q w e r t y u i o p`) | Single chars | 30 | Bright ocean horizon, seagulls, waves (SVG/Canvas) | Smooth horizontal shoreline pan |
| 3 | **Autumn Woods** | Bottom row (`z x c v b n m`) | Single chars | 30 | Warm amber forest, falling leaves | Slow parallax forest pan |
| 4 | **City Dusk** | Full alphabet (`a–z`) | Single chars | 40 | Purple/orange twilight skyline with lit windows | Wide panoramic skyline scroll |
| 5 | **Starlight Desert** | Short 3-letter words (`cat`, `sun`, `sky`, `run`, ...) | Short words | 25 | Deep indigo night sky, sand dunes, twinkling stars | Slow dune & starfield pan |
| 6 | **Neon Arcade** | Common 4–5 letter words (`code`, `jump`, `spark`, `laser`, ...) | Medium words | 30 | Dark grid, glowing cyan/magenta synthwave sun | Fast-paced horizon grid scroll |
| 7 | **Stormy Peaks** | Mixed case letters (`A–Z`, `a–z`) | Single chars | 45 | Dramatic mountain silhouettes, rain & lightning flashes | Moody panoramic mountain pan |
| 8 | **Clockwork Tower** | Numbers (`0–9`) + short words | Mixed chars & words | 35 | Brass gears, sepia steampunk sky | Vertical + horizontal gear drift |
| 9 | **Cyber Terminal** | Code symbols (`! @ # $ % & * ( ) - _ = +`) & keywords | Mixed symbols & words | 40 | Matrix-inspired dark green/black rain & circuit traces | Subtle horizontal circuit pan |
| 10 | **Orbital Finale** | Long words & mixed alphanumeric/symbols | Long words & combos | 50 | Deep space nebula, orbiting rings, distant planet | Wide panoramic space/nebula sweep |
| 11 | **Midnight Crypt** | Horror words (`crypt`, `ghost`, `phantom`, `curse`, ...) | Words | 40 | Blood moon, haunted manor, tombstones, drifting fog | Slow eerie graveyard pan |

## Level Config Schema (Reference)
Each level entry in `js/levels/` should specify:
- `id`: Numeric level identifier (`1`–`10+`)
- `name`: Display title
- `description`: Short flavor/instruction text
- `mode`: `"chars"` | `"words"` | `"mixed"`
- `targets`: Array of allowed characters or word list
- `targetCount`: Number of targets to destroy to clear the level
- `spawnIntervalMs`: Base spawn interval (scaled by difficulty)
- `fallSpeed`: Base fall speed in px/sec (scaled by difficulty)
- `caseSensitive`: `boolean`
- `background`:
  - `type`: `"procedural"` | `"svg"` | `"image"`
  - `asset`: Path or generator ID
  - `scroll`: `{ direction: "ltr" | "rtl" | "none", spanRatio: number }` (e.g., `spanRatio: 2.5` for a 2.5× wide panoramic wallpaper)
- `theme`: Primary, secondary, and target highlight colors
