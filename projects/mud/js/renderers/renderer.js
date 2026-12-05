/**
 * Renderer registry allowing seamless switching between ASCII, Glyph, and SVG modes.
 */
import { renderAscii } from "./ascii-renderer.js";
import { renderGlyph } from "./glyph-renderer.js";
import { renderSvg } from "./svg-renderer.js";

const RENDERERS = {
  ascii: renderAscii,
  glyph: renderGlyph,
  svg: renderSvg,
};

export const VIEWPORT_WIDTH = 15;
export const VIEWPORT_HEIGHT = 11;

export function getViewportCoords(player) {
  const halfW = Math.floor(VIEWPORT_WIDTH / 2);
  const halfH = Math.floor(VIEWPORT_HEIGHT / 2);
  const rows = [];
  for (let vy = 0; vy < VIEWPORT_HEIGHT; vy++) {
    const row = [];
    for (let vx = 0; vx < VIEWPORT_WIDTH; vx++) {
      row.push({
        x: player.x - halfW + vx,
        y: player.y - halfH + vy,
      });
    }
    rows.push(row);
  }
  return rows;
}

export function renderMap(mode, container, world, player) {
  const fn = RENDERERS[mode] || renderAscii;
  fn(container, world, player);
}
