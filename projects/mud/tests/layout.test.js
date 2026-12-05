import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const baseCss = readFileSync(path.join(root, "css/base.css"), "utf8");
const indexHtml = readFileSync(path.join(root, "index.html"), "utf8");

function getRuleBody(css, selectorPattern) {
  const match = css.match(new RegExp(`${selectorPattern}\\s*\\{([^}]*)\\}`, "m"));
  assert.ok(match, `Expected CSS rule matching ${selectorPattern}`);
  return match[1];
}

test("mobile controls are hidden by default and not overridden by flex display", () => {
  assert.match(indexHtml, /<div id="mobile-controls" class="mobile-controls" hidden>/);
  const hiddenRule = getRuleBody(baseCss, "\\.mobile-controls\\[hidden\\]");
  assert.match(hiddenRule, /display:\s*none\s*;/);
});

test("map and log panels prevent horizontal/vertical overflow outside their boxes", () => {
  const gameActive = getRuleBody(baseCss, "#screen-game\\.active");
  assert.match(gameActive, /height:\s*100vh\s*;/);
  assert.match(gameActive, /overflow:\s*hidden\s*;/);

  const panels = getRuleBody(baseCss, "\\.map-panel,\\s*\\.log-panel");
  assert.match(panels, /min-width:\s*0\s*;/);
  assert.match(panels, /min-height:\s*0\s*;/);
  assert.match(panels, /overflow:\s*hidden\s*;/);

  const mapContainer = getRuleBody(baseCss, "\\.map-container");
  assert.match(mapContainer, /max-width:\s*100%\s*;/);
  assert.match(mapContainer, /overflow:\s*auto\s*;/);
});

test("game-layout map column is wide enough for the starter-village map", () => {
  const layout = getRuleBody(baseCss, "\\.game-layout");
  const colsMatch = layout.match(/grid-template-columns:\s*minmax\([^,]+,\s*(\d+)px\)/);
  assert.ok(colsMatch, "Expected minmax(..., Npx) in .game-layout");
  assert.ok(Number(colsMatch[1]) >= 480, `Map column max width (${colsMatch[1]}px) is too narrow`);
});
