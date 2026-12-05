import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { attrModifier, resolveAttack, rollDice, skillCheck } from "../js/engine/combat.js";
import { DialogRunner } from "../js/engine/dialog.js";
import { createPlayer, GameEngine } from "../js/engine/game.js";
import { parseCommand } from "../js/engine/parser.js";
import { World } from "../js/engine/world.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

function loadJson(rel) {
  return JSON.parse(readFileSync(path.join(root, rel), "utf8"));
}

function loadTestCatalogs() {
  return {
    races: loadJson("data/races.json"),
    classes: loadJson("data/classes.json"),
    skills: loadJson("data/skills.json"),
    commands: loadJson("data/commands.json"),
    actions: loadJson("data/actions.json"),
    items: [...loadJson("data/items/weapons.json"), ...loadJson("data/items/tools.json")],
    props: loadJson("data/items/props.json"),
    npcs: [...loadJson("data/characters/templates.json"), ...loadJson("data/characters/npcs.json")],
  };
}

test("parseCommand parses movement, explicit interactions, and social commands", () => {
  assert.deepEqual(parseCommand("n").dir, "north");
  assert.deepEqual(parseCommand("s").dir, "south");
  assert.deepEqual(parseCommand("w").dir, "west");
  assert.deepEqual(parseCommand("e").dir, "east");
  assert.deepEqual(parseCommand("open door"), { type: "open", target: "door", raw: "open door" });
  assert.deepEqual(parseCommand("sit chair"), { type: "sit", target: "chair", raw: "sit chair" });
  assert.deepEqual(parseCommand("chop tree"), { type: "chop", target: "tree", raw: "chop tree" });
  assert.deepEqual(parseCommand("cast firebolt goblin"), {
    type: "cast",
    spell: "firebolt",
    target: "goblin",
    raw: "cast firebolt goblin",
  });
  assert.deepEqual(parseCommand("whisper bram hello there"), {
    type: "whisper",
    target: "bram",
    message: "hello there",
    raw: "whisper bram hello there",
  });
  assert.deepEqual(parseCommand("quit"), { type: "quit", raw: "quit" });
  assert.deepEqual(parseCommand("exit"), { type: "quit", raw: "exit" });
});

test("D&D modifiers, dice, skill checks, and attack resolution", () => {
  assert.equal(attrModifier(10), 0);
  assert.equal(attrModifier(14), 2);
  assert.equal(attrModifier(8), -1);

  const fixed = rollDice("2d6+3", () => 0.5); // each d6 -> 4
  assert.equal(fixed.total, 11);

  const catalogs = loadTestCatalogs();
  const mage = createPlayer({
    name: "Lyra",
    race: catalogs.races.find((r) => r.id === "elf"),
    cls: catalogs.classes.find((c) => c.id === "mage"),
    attributes: { STR: 8, DEX: 14, CON: 12, INT: 16, WIS: 12, CHA: 10 },
    skills: ["arcana", "perception"],
    itemsCatalog: catalogs.items,
  });

  assert.equal(mage.classId, "mage");
  assert.ok(mage.maxMana > 0);
  assert.ok(mage.spells.some((s) => s.id === "firebolt"));

  const check = skillCheck(mage, "arcana", 12, catalogs.skills, () => 0.5); // d20 = 11 + 3(INT) + 2(prof) = 16
  assert.equal(check.success, true);

  const atk = resolveAttack(mage, { ac: 12 }, catalogs.items.find((i) => i.id === "oak-staff"), () => 0.99);
  assert.equal(atk.isCrit, true);
  assert.equal(atk.hit, true);
});

test("World movement, doors, chairs, solid wardrobes, and chopping trees", () => {
  const catalogs = loadTestCatalogs();
  const worldData = loadJson("data/worlds/starter-village/world.json");
  const buildingsData = loadJson("data/worlds/starter-village/buildings.json");
  const world = new World(worldData, buildingsData, catalogs.props, catalogs.npcs);

  const ranger = createPlayer({
    name: "Kael",
    race: catalogs.races.find((r) => r.id === "human"),
    cls: catalogs.classes.find((c) => c.id === "ranger"),
    attributes: { STR: 14, DEX: 14, CON: 12, INT: 10, WIS: 12, CHA: 10 },
    skills: ["woodcutting", "perception"],
    itemsCatalog: catalogs.items,
  });

  const engine = new GameEngine({ world, player: ranger, catalogs, rng: () => 0.7 });

  // Spawn is (3,3) inside tavern. South (3,4) is a closed door.
  let res = engine.execute("s");
  assert.equal(ranger.y, 3);
  assert.match(res.logs[0].text, /closed/i);

  // Open door, then move south through it
  res = engine.execute("open door");
  assert.equal(res.turnAdvanced, true);
  res = engine.execute("s");
  assert.equal(ranger.y, 4);

  // Move back to (3,2) where chair is and sit
  engine.execute("n");
  engine.execute("n");
  assert.equal(ranger.x, 3);
  assert.equal(ranger.y, 2);
  res = engine.execute("sit chair");
  assert.equal(ranger.sitting, true);

  // Move to (12,2) adjacent to tree at (13,1) and chop it
  ranger.x = 13;
  ranger.y = 2;
  res = engine.execute("chop tree");
  assert.equal(res.turnAdvanced, true);
  assert.ok(ranger.inventory.includes("firewood"));

  // Unequip and re-equip mainHand
  assert.equal(ranger.equipment.mainHand, "iron-axe");
  engine.execute("unequip Iron Axe");
  assert.equal(ranger.equipment.mainHand, null);
  engine.execute("equip Iron Axe");
  assert.equal(ranger.equipment.mainHand, "iron-axe");

  // Drop firewood in safe tavern -> stays on ground up to 10 turns
  ranger.x = 3;
  ranger.y = 2;
  engine.execute("drop Firewood");
  const dropCell = world.getCell(ranger.x, ranger.y);
  assert.equal(dropCell.items.length, 1);
  assert.equal(dropCell.items[0].ttl, 9); // 1 turn already ticked on drop
  for (let i = 0; i < 9; i++) {
    engine.execute("shout hello");
  }
  assert.equal(dropCell.items.length, 0);
});

test("Mage spellcasting and nearby hostile NPC turn", () => {
  const catalogs = loadTestCatalogs();
  const worldData = loadJson("data/worlds/starter-village/world.json");
  const buildingsData = loadJson("data/worlds/starter-village/buildings.json");
  const world = new World(worldData, buildingsData, catalogs.props, catalogs.npcs);

  const mage = createPlayer({
    name: "Lyra",
    race: catalogs.races.find((r) => r.id === "elf"),
    cls: catalogs.classes.find((c) => c.id === "mage"),
    attributes: { STR: 8, DEX: 14, CON: 12, INT: 16, WIS: 12, CHA: 10 },
    skills: ["arcana"],
    itemsCatalog: catalogs.items,
  });

  const engine = new GameEngine({ world, player: mage, catalogs, rng: () => 0.8 });
  // Place mage near goblin scout at (12,3)
  mage.x = 11;
  mage.y = 3;
  const startMana = mage.mana;
  const res = engine.execute("cast firebolt goblin");
  assert.equal(res.turnAdvanced, true);
  assert.ok(mage.mana < startMana);
});

test("DialogRunner handles branching choices and item rewards", () => {
  const catalogs = loadTestCatalogs();
  const dialogData = loadJson("data/dialogs/tavern-keeper.json");
  const player = createPlayer({
    name: "Bryn",
    race: catalogs.races[0],
    cls: catalogs.classes[0],
    attributes: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 16 },
    skills: ["persuasion"],
    itemsCatalog: catalogs.items,
  });

  const runner = new DialogRunner(dialogData, player, catalogs.skills, catalogs.items, () => 0.8);
  const startInvCount = player.inventory.length;
  const res = runner.choose(1); // Persuasion DC 11 -> succeeds -> gives health-potion
  assert.equal(res.ended, false);
  assert.equal(player.inventory.length, startInvCount + 1);
});

test("GameEngine.getSuggestions lists all nearby NPCs, objects, ground items, and inventory without filtering", () => {
  const catalogs = loadTestCatalogs();
  const worldData = loadJson("data/worlds/starter-village/world.json");
  const buildingsData = loadJson("data/worlds/starter-village/buildings.json");
  const world = new World(worldData, buildingsData, catalogs.props, catalogs.npcs);

  const warrior = createPlayer({
    name: "Thane",
    race: catalogs.races[0],
    cls: catalogs.classes[0],
    attributes: { STR: 14, DEX: 12, CON: 12, INT: 10, WIS: 10, CHA: 10 },
    skills: ["athletics"],
    itemsCatalog: catalogs.items,
  });

  const engine = new GameEngine({ world, player: warrior, catalogs });
  // Place at (3,2) next to chair, Bram nearby, and drop an item
  warrior.x = 3;
  warrior.y = 2;
  world.getCell(3, 2).items.push({ id: "firewood", ttl: 10 });

  const suggestions = engine.getSuggestions("attack ");
  const labels = suggestions.map((s) => s.label);
  assert.ok(labels.includes("Bram the Innkeeper"));
  assert.ok(labels.includes("wooden chair"));
  assert.ok(labels.includes("Firewood"));
  assert.ok(labels.includes("Iron Sword"));

  // Incompatible verb on a valid target returns clear "You cannot ..." message
  const openSword = engine.execute("open Iron Sword");
  assert.equal(openSword.logs[0].text, "You cannot open Iron Sword.");
  const attackChair = engine.execute("attack wooden chair");
  assert.equal(attackChair.logs[0].text, "You cannot attack wooden chair.");
});
