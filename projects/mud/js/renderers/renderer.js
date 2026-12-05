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

export function renderMap(mode, container, world, player) {
  const fn = RENDERERS[mode] || renderAscii;
  fn(container, world, player);
}
