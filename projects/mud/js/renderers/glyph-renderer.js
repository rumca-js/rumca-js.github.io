/**
 * Unicode / Emoji glyph grid renderer.
 */
import { VIEWPORT_WIDTH, getViewportCoords } from "./renderer.js";

const TERRAIN_GLYPHS = {
  grass: "·",
  floor: "▫",
  road: "═",
  wall: "🧱",
  water: "🌊",
  tree: "🌲",
  portal: "🌀",
};

const PROP_GLYPHS = {
  chair: "🪑",
  wardrobe: "🗄",
  tree: "🌲",
  "fruit-tree": "🌳",
};

const NPC_GLYPHS = {
  Goblin: "👺",
  Troll: "🧌",
  Human: "🧑",
  Elf: "🧝",
};

export function renderGlyph(container, world, player) {
  container.className = "map-grid map-glyph";
  container.style.gridTemplateColumns = `repeat(${VIEWPORT_WIDTH}, 1.7rem)`;
  container.innerHTML = "";

  const frag = document.createDocumentFragment();
  for (const row of getViewportCoords(player)) {
    for (const { x, y } of row) {
      const cell = world.getCell(x, y);
      const span = document.createElement("span");
      if (!cell) {
        span.className = "map-cell cell-void";
        span.textContent = " ";
        span.title = `Beyond map (${x},${y})`;
        frag.appendChild(span);
        continue;
      }

      let glyph = TERRAIN_GLYPHS[cell.terrain] || "·";
      let cls = `cell-${cell.terrain}`;
      let title = cell.terrain;

      const door = cell.props.find((p) => p.openable);
      if (door) {
        glyph = door.open ? "🔓" : "🚪";
        cls = "cell-door";
        title = door.name;
      } else if (cell.props[0]) {
        const p = cell.props[0];
        glyph = PROP_GLYPHS[p.type] || p.glyph || glyph;
        cls = `cell-${p.type}`;
        title = p.name;
      } else if (cell.items.length) {
        glyph = "✨";
        cls = "cell-item";
        title = "Item on ground";
      }

      if (cell.skull) {
        glyph = "💀";
        cls = "cell-skull";
        title = "Skull (site of death)";
      }

      const npc = world.getNpcAt(x, y);
      if (npc) {
        glyph = NPC_GLYPHS[npc.race] || "👤";
        cls = npc.aggressiveness === "hostile" ? "cell-hostile" : "cell-friendly";
        title = npc.name;
      }

      if (player.x === x && player.y === y) {
        if (player.hp <= 0) {
          glyph = "💀";
          cls = "cell-skull";
          title = "You (Slain)";
        } else {
          glyph = "🧙";
          cls = "cell-player";
          title = "You";
        }
      }

      span.className = `map-cell ${cls}${cell.lit ? " cell-lit" : ""}`;
      span.textContent = glyph;
      span.title = `${title} (${x},${y})`;
      frag.appendChild(span);
    }
  }
  container.appendChild(frag);
}
