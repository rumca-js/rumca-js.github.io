/**
 * Colored ASCII monospace grid renderer.
 */

function cellAppearance(cell, world, player) {
  if (player.x === cell.x && player.y === cell.y) {
    return { ch: "@", cls: "cell-player", title: "You" };
  }
  const npc = world.getNpcAt(cell.x, cell.y);
  if (npc) {
    const cls =
      npc.aggressiveness === "hostile"
        ? "cell-hostile"
        : npc.aggressiveness === "friendly"
        ? "cell-friendly"
        : "cell-npc";
    return { ch: npc.glyph || "N", cls, title: npc.name };
  }
  const door = cell.props.find((p) => p.openable);
  if (door) {
    return { ch: door.open ? "/" : "+", cls: "cell-door", title: door.name };
  }
  const prop = cell.props[0];
  if (prop) {
    return { ch: prop.glyph || cell.symbol, cls: `cell-${prop.type}`, title: prop.name };
  }
  if (cell.items.length) {
    return { ch: "*", cls: "cell-item", title: "Item(s) on ground" };
  }
  return { ch: cell.symbol, cls: `cell-${cell.terrain}`, title: cell.terrain };
}

export function renderAscii(container, world, player) {
  container.className = "map-grid map-ascii";
  container.style.gridTemplateColumns = `repeat(${world.width}, 1.35rem)`;
  container.innerHTML = "";

  const frag = document.createDocumentFragment();
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const cell = world.getCell(x, y);
      const { ch, cls, title } = cellAppearance(cell, world, player);
      const span = document.createElement("span");
      span.className = `map-cell ${cls}${cell.lit ? " cell-lit" : ""}`;
      span.textContent = ch;
      span.title = `${title} (${x},${y})`;
      frag.appendChild(span);
    }
  }
  container.appendChild(frag);
}
