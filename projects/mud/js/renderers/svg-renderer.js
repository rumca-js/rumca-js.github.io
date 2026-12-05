/**
 * Inline SVG tile & entity renderer.
 */
import { VIEWPORT_HEIGHT, VIEWPORT_WIDTH, getViewportCoords } from "./renderer.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function tileBg(terrain, lit) {
  if (lit) return "#4d4522";
  switch (terrain) {
    case "wall":
      return "#3b3842";
    case "floor":
      return "#3a2b20";
    case "road":
      return "#4e4a44";
    case "water":
      return "#1e3a5f";
    case "tree":
      return "#1f3a24";
    case "portal":
      return "#2e244d";
    default:
      return "#233322";
  }
}

function appendSkull(svg, gx, gy) {
  const head = document.createElementNS(SVG_NS, "circle");
  head.setAttribute("cx", gx + 13);
  head.setAttribute("cy", gy + 11);
  head.setAttribute("r", 6);
  head.setAttribute("fill", "#e8e8e8");
  svg.appendChild(head);

  const jaw = document.createElementNS(SVG_NS, "rect");
  jaw.setAttribute("x", gx + 9);
  jaw.setAttribute("y", gy + 15);
  jaw.setAttribute("width", 8);
  jaw.setAttribute("height", 4);
  jaw.setAttribute("rx", 1);
  jaw.setAttribute("fill", "#e8e8e8");
  svg.appendChild(jaw);

  for (const ex of [gx + 10, gx + 14]) {
    const eye = document.createElementNS(SVG_NS, "circle");
    eye.setAttribute("cx", ex + 0.8);
    eye.setAttribute("cy", gy + 11);
    eye.setAttribute("r", 1.3);
    eye.setAttribute("fill", "#1a1a1a");
    svg.appendChild(eye);
  }
}

export function renderSvg(container, world, player) {
  container.className = "map-grid map-svg";
  container.style.gridTemplateColumns = "1fr";
  container.innerHTML = "";

  const tileSize = 26;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${VIEWPORT_WIDTH * tileSize} ${VIEWPORT_HEIGHT * tileSize}`);
  svg.setAttribute("class", "map-svg-canvas");

  const rows = getViewportCoords(player);
  for (let vy = 0; vy < rows.length; vy++) {
    for (let vx = 0; vx < rows[vy].length; vx++) {
      const { x, y } = rows[vy][vx];
      const cell = world.getCell(x, y);
      const gx = vx * tileSize;
      const gy = vy * tileSize;

      const rect = document.createElementNS(SVG_NS, "rect");
      rect.setAttribute("x", gx);
      rect.setAttribute("y", gy);
      rect.setAttribute("width", tileSize - 1);
      rect.setAttribute("height", tileSize - 1);
      rect.setAttribute("rx", 3);
      rect.setAttribute("fill", cell ? tileBg(cell.terrain, cell.lit) : "#000000");
      svg.appendChild(rect);

      if (!cell) continue;

      // Props
      const door = cell.props.find((p) => p.openable);
      if (door) {
        const d = document.createElementNS(SVG_NS, "rect");
        d.setAttribute("x", gx + 6);
        d.setAttribute("y", gy + 4);
        d.setAttribute("width", door.open ? 4 : 14);
        d.setAttribute("height", 18);
        d.setAttribute("fill", "#c78b4a");
        svg.appendChild(d);
      } else if (cell.props.some((p) => p.type === "tree" || p.type === "fruit-tree")) {
        const tri = document.createElementNS(SVG_NS, "polygon");
        tri.setAttribute("points", `${gx + 13},${gy + 3} ${gx + 4},${gy + 21} ${gx + 22},${gy + 21}`);
        tri.setAttribute("fill", cell.props.some((p) => p.type === "fruit-tree") ? "#4aa858" : "#3b8c47");
        svg.appendChild(tri);
      } else if (cell.props.some((p) => p.type === "chair")) {
        const c = document.createElementNS(SVG_NS, "rect");
        c.setAttribute("x", gx + 8);
        c.setAttribute("y", gy + 8);
        c.setAttribute("width", 10);
        c.setAttribute("height", 10);
        c.setAttribute("fill", "#a6754b");
        svg.appendChild(c);
      } else if (cell.props.some((p) => p.type === "wardrobe")) {
        const w = document.createElementNS(SVG_NS, "rect");
        w.setAttribute("x", gx + 4);
        w.setAttribute("y", gy + 4);
        w.setAttribute("width", 18);
        w.setAttribute("height", 18);
        w.setAttribute("fill", "#6b472b");
        svg.appendChild(w);
      } else if (cell.items.length && !cell.skull) {
        const dot = document.createElementNS(SVG_NS, "circle");
        dot.setAttribute("cx", gx + 13);
        dot.setAttribute("cy", gy + 13);
        dot.setAttribute("r", 4);
        dot.setAttribute("fill", "#f0c94d");
        svg.appendChild(dot);
      }

      if (cell.skull) {
        appendSkull(svg, gx, gy);
      }

      const npc = world.getNpcAt(x, y);
      if (npc) {
        const circ = document.createElementNS(SVG_NS, "circle");
        circ.setAttribute("cx", gx + 13);
        circ.setAttribute("cy", gy + 13);
        circ.setAttribute("r", 8);
        circ.setAttribute(
          "fill",
          npc.aggressiveness === "hostile" ? "#d94f4f" : npc.aggressiveness === "friendly" ? "#4fb0d9" : "#d9a94f"
        );
        svg.appendChild(circ);
      }

      if (player.x === x && player.y === y) {
        if (player.hp <= 0) {
          appendSkull(svg, gx, gy);
        } else {
          const pCirc = document.createElementNS(SVG_NS, "circle");
          pCirc.setAttribute("cx", gx + 13);
          pCirc.setAttribute("cy", gy + 13);
          pCirc.setAttribute("r", 9);
          pCirc.setAttribute("fill", "#7cf29c");
          pCirc.setAttribute("stroke", "#ffffff");
          pCirc.setAttribute("stroke-width", "2");
          svg.appendChild(pCirc);
        }
      }
    }
  }

  container.appendChild(svg);
}
