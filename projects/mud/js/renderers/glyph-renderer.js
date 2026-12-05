/**
 * Unicode / Emoji glyph grid renderer.
 */

const TERRAIN_GLYPHS = {
  grass: "·",
  floor: "▫",
  road: "═",
  wall: "🧱",
  water: "🌊",
  tree: "🌲",
};

const PROP_GLYPHS = {
  chair: "🪑",
  wardrobe: "🗄",
  tree: "🌲",
};

const NPC_GLYPHS = {
  Goblin: "👺",
  Troll: "🧌",
  Human: "🧑",
  Elf: "🧝",
};

export function renderGlyph(container, world, player) {
  container.className = "map-grid map-glyph";
  container.style.gridTemplateColumns = `repeat(${world.width}, 1.7rem)`;
  container.innerHTML = "";

  const frag = document.createDocumentFragment();
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const cell = world.getCell(x, y);
      const span = document.createElement("span");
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

      const npc = world.getNpcAt(x, y);
      if (npc) {
        glyph = NPC_GLYPHS[npc.race] || "👤";
        cls = npc.aggressiveness === "hostile" ? "cell-hostile" : "cell-friendly";
        title = npc.name;
      }

      if (player.x === x && player.y === y) {
        glyph = "🧙";
        cls = "cell-player";
        title = "You";
      }

      span.className = `map-cell ${cls}${cell.lit ? " cell-lit" : ""}`;
      span.textContent = glyph;
      span.title = `${title} (${x},${y})`;
      frag.appendChild(span);
    }
  }
  container.appendChild(frag);
}
