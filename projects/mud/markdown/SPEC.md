# MUD Game — Technical Specification

## 1. Overview
A static, browser-based 2D-grid Multi-User Dungeon (MUD) style RPG built with vanilla HTML, CSS, and ES Modules (`type="module"`), hostable directly on GitHub Pages with no build step. All game content (worlds, buildings, items, races, classes, skills, NPCs, dialogs, actions) is data-driven via JSON files under `data/`.

## 2. Core Architecture

### 2.1 Screens & Flow
1. **Start Menu**: `Start Game` (opens Character Creator), `Continue` (if `localStorage` save exists), `Options`.
2. **Options**:
   - UI Theme (`dark-fantasy`, `retro-amber`, `forest-parchment`)
   - Map Display Mode (`ascii`, `glyph`, `svg`)
   - Audio Enabled (`on`/`off`)
   - Mobile Controls (`on`/`off` — shows on-screen D-pad & quick-action bar)
3. **Character Creator**:
   - Name input
   - Race selection (`data/races.json`) — applies attribute bonuses and traits
   - Class selection (`data/classes.json`: Warrior, Rogue, Mage, Ranger) — sets base HP, Stamina, Mana, starting equipment, and class skills
   - Attributes: `STR`, `DEX`, `CON`, `INT`, `WIS`, `CHA` (point-buy or roll, with D&D modifier `Math.floor((score - 10) / 2)`)
   - Skill selection (`data/skills.json`): player picks bonus proficiencies (e.g. `woodcutting`, `athletics`, `stealth`, `persuasion`, `arcana`, `perception`, `lockpicking`)

### 2.2 World & 2D Grid Model
- A world is a 2D grid of `(x, y)` cells loaded from `data/worlds/<worldId>/world.json`.
- Each cell has:
  - `terrain`: floor, grass, path, water, tree, wall, etc.
  - `passable`: boolean (walls, water, solid props like `wardrobe` block movement; `chair` is passable and sittable).
  - `description`: text shown above the command input when the player enters or `look`s.
  - `props`: array of interactive objects (`door`, `chair`, `wardrobe`, `tree`, `chest`, etc.) with state (`open`, `locked`, `chopped`).
  - `items`: ground items.
  - `activator` (optional): triggered on enter (`trap`, `light`, `spawn_npc`, `message`, `ambient_sound`), with `once` flag.
  - `ambientSound` (optional): sound key or audio file path to loop while in that cell/zone.
- **Buildings** (`buildings.json`): multi-cell structures defined by bounding boxes or cell lists with interior descriptions, walls, and doors.

### 2.3 Command Parser (`js/engine/parser.js`)
- All gameplay actions are typed into the command input (including `n`, `s`, `e`, `w`).
- Supports:
  - Movement: `n`, `s`, `e`, `w` (or `north`, `south`, `east`, `west`)
  - Observation: `look` / `l`, `examine <target>`
  - Social: `shout <msg>`, `whisper <target> <msg>`, `talk <npc>`
  - World interaction (explicit): `open <target>`, `close <target>`, `sit <target>`, `stand`, `chop <target>`, `take <item>`, `drop <item>`, `equip <item>`, `use <item>`
  - Combat & Magic: `attack <target>`, `cast <spell> [target]`
  - Utility: `help` / `commands`, `stats`, `inventory`, `save`, `clear`

### 2.4 Turn Loop & Nearby Actors (`js/engine/game.js`)
- Strictly **turn-based**: each valid player action advances the world by 1 turn.
- After the player acts, all **alive NPCs/enemies within active radius** (e.g. Manhattan distance `<= 6`) take 1 turn:
  - `aggressiveness`: `"hostile"` moves toward or attacks player if in range; `"neutral"` idles/wanders unless attacked; `"friendly"` idles/wanders.
- Status effects: sitting on a chair grants minor stamina recovery per turn; moving/attacking/chopping consumes stamina; Mage spells consume mana.

### 2.5 D&D Mechanics (`js/engine/combat.js`)
- **Skill Check**: `d20 + attrModifier + (proficient ? 2 : 0) >= DC`
- **Attack Roll**: `d20 + attackAttrMod + weaponBonus >= target.ac` (natural 20 = critical hit, double dice).
- **Damage**: weapon/spell dice (e.g. `1d8 + STR mod`).

### 2.6 Dialogs (`js/engine/dialog.js`)
- Stored per NPC in `data/dialogs/<id>.json` as a node graph (`nodes` map with `text` and `choices`).
- Choices can have `condition` (e.g. `{ "skill": "persuasion", "dc": 12 }` or `{ "hasItem": "goblin-ear" }`) and `effects` (`giveItem`, `heal`, `xp`, `setFlag`).
- UI includes a **Dialog Graph Viewer** button that renders the NPC's dialog nodes & edges visually so authors can inspect conversation flows.

### 2.7 Renderers (`js/renderers/`)
- Common interface: `render(container, state)`
- Modes: `ascii` (colored monospace grid), `glyph` (Unicode/emoji symbols), `svg` (inline SVG tile/entity sprites).

### 2.8 Audio (`js/engine/audio.js`)
- Uses Web Audio API synthesis (patterned after `projects/keyboard/js/engine/audio.js`) for instant zero-asset SFX (`step`, `hit`, `miss`, `chop`, `door`, `sit`, `trap`, `spell`, `shout`, `ui`).
- Also supports loading and looping `.mp3`/`.ogg` files from `assets/audio/` when specified by `ambientSound` or event `sound` fields.
