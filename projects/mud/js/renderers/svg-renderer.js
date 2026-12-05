/**
 * Inline SVG tile & entity renderer.
 */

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
    default:
      return "#233322";
  }
}

export function renderSvg(container, world, player) {
  container.className = "map-grid map-svg";
  container.style.gridTemplateColumns = "1fr";
  container.innerHTML = "";

  const tileSize = 26;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${world.width * tileSize} ${world.height * tileSize}`);
  svg.setAttribute("class", "map-svg-canvas");

  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const cell = world.getCell(x, y);
      const gx = x * tileSize;
      const gy = y * tileSize;

      const rect = document.createElementNS(SVG_NS, "rect");
      rect.setAttribute("x", gx);
      rect.setAttribute("y", gy);
      rect.setAttribute("width", tileSize - 1);
      rect.setAttribute("height", tileSize - 1);
      rect.setAttribute("rx", 3);
      rect.setAttribute("fill", tileBg(cell.terrain, cell.lit));
      svg.appendChild(rect);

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
      } else if (cell.props.some((p) => p.type === "tree")) {
        const tri = document.createElementNS(SVG_NS, "polygon");
        tri.setAttribute("points", `${gx + 13},${gy + 3} ${gx + 4},${gy + 21} ${gx + 22},${gy + 21}`);
        tri.setAttribute("fill", "#3b8c47");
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
      } else if (cell.items.length) {
        const dot = document.createElementNS(SVG_NS, "circle");
        dot.setAttribute("cx", gx + 13);
        dot.setAttribute("cy", gy + 13);
        dot.setAttribute("r", 4);
        dot.setAttribute("fill", "#f0c94d");
        svg.appendChild(dot);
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

  container.appendChild(svg);
}
