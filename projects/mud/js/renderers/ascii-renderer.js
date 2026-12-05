/**
 * Colored ASCII monospace grid renderer.
 */
import { VIEWPORT_WIDTH, getViewportCoords } from "./renderer.js";

function cellAppearance(cell, world, player) {
  if (player.x === cell.x && player.y === cell.y) {
    if (player.hp <= 0) {
      return { ch: "☠", cls: "cell-skull", title: "You (Slain)" };
    }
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
  if (cell.skull) {
    return { ch: "☠", cls: "cell-skull", title: "Skull (site of death)" };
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
  container.style.gridTemplateColumns = `repeat(${VIEWPORT_WIDTH}, 1.35rem)`;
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
      } else {
        const { ch, cls, title } = cellAppearance(cell, world, player);
        span.className = `map-cell ${cls}${cell.lit ? " cell-lit" : ""}`;
        span.textContent = ch;
        span.title = `${title} (${x},${y})`;
      }
      frag.appendChild(span);
    }
  }
  container.appendChild(frag);
}
