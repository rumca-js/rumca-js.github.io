import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { attrModifier, resolveAttack, rollDice, skillCheck } from "../js/engine/combat.js";
import { DialogRunner } from "../js/engine/dialog.js";
import { createPlayer, GameEngine, grantXp, spendAttributePoint, xpForNextLevel } from "../js/engine/game.js";
import { CommandHistory, parseCommand } from "../js/engine/parser.js";
import { World } from "../js/engine/world.js";
import { getViewportCoords, VIEWPORT_HEIGHT, VIEWPORT_WIDTH } from "../js/renderers/renderer.js";
import { InlineDialogView } from "../js/ui/dialog-view.js";
import { LogView } from "../js/ui/narrative-view.js";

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

test("examine command displays attributes for inventory and ground items", () => {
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

  const exSword = engine.execute("examine Iron Sword");
  assert.match(exSword.logs[0].text, /Iron Sword \(weapon, mainHand, Damage: 1d8, Attack: STR, Tags: sword, melee\):/);

  const exPotion = engine.execute("examine Health Potion");
  assert.match(exPotion.logs[0].text, /Health Potion \(consumable, Heal: 2d4\+2, Tags: potion\):/);

  world.getCell(warrior.x, warrior.y).items.push({ id: "wooden-shield", ttl: 10 });
  const exShield = engine.execute("examine Wooden Shield");
  assert.match(exShield.logs[0].text, /Wooden Shield \(armor, offHand, AC \+2, Tags: shield\):/);
});

test("inventory command logs inventory in command history instead of opening a window", () => {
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

  const invRes = engine.execute("inventory");
  assert.equal(invRes.openPanel, null);
  assert.match(invRes.logs[0].text, /^Inventory: .*Iron Sword.*\(equipped: mainHand\)/);

  warrior.inventory = [];
  warrior.equipment = { mainHand: null, offHand: null };
  const emptyRes = engine.execute("i");
  assert.equal(emptyRes.openPanel, null);
  assert.equal(emptyRes.logs[0].text, "Your inventory is empty.");
});

test("stats command logs character stats in command output instead of opening a window", () => {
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
  const statsRes = engine.execute("stats");
  assert.equal(statsRes.openPanel, null);
  assert.equal(statsRes.turnAdvanced, false);
  const combined = statsRes.logs.map((l) => l.text).join("\n");
  assert.match(combined, /Thane .*Level 1 \| XP: 0\/100 \| AC:/);
  assert.match(combined, /HP: \d+\/\d+ \| Stamina: \d+\/\d+/);
  assert.match(combined, /Attributes: STR: \d+ \([+-]\d+\)/);
  assert.match(combined, /Skills: athletics/);
});

test("CommandHistory iterates previous/next commands and caps at 30 entries", () => {
  const history = new CommandHistory(30);
  assert.equal(history.previous("draft"), null);

  for (let i = 1; i <= 35; i++) {
    history.push(`cmd-${i}`);
  }
  assert.equal(history.entries.length, 30);
  assert.equal(history.entries[0], "cmd-6");
  assert.equal(history.entries[29], "cmd-35");

  assert.equal(history.previous("unsent"), "cmd-35");
  assert.equal(history.previous(), "cmd-34");
  assert.equal(history.next(), "cmd-35");
  assert.equal(history.next(), "unsent");
  assert.equal(history.next(), null);
});

test("starter-village cell descriptions have at least 3 sentences", () => {
  const catalogs = loadTestCatalogs();
  const worldData = loadJson("data/worlds/starter-village/world.json");
  const buildingsData = loadJson("data/worlds/starter-village/buildings.json");
  const world = new World(worldData, buildingsData, catalogs.props, catalogs.npcs);

  const countSentences = (text) =>
    String(text || "")
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean).length;

  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const cell = world.getCell(x, y);
      assert.ok(
        countSentences(cell.description) >= 3,
        `Expected >= 3 sentences at (${x},${y}), got: ${cell.description}`
      );
    }
  }
});

test("InlineDialogView numbers choices and selects responses via numeric input", () => {
  const catalogs = loadTestCatalogs();
  const dialogData = loadJson("data/dialogs/tavern-keeper.json");
  const player = createPlayer({
    name: "Aria",
    race: catalogs.races[0],
    cls: catalogs.classes[0],
    attributes: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 14 },
    skills: ["persuasion"],
    itemsCatalog: catalogs.items,
  });

  const makeEl = (tag = "div") => ({
    tagName: tag,
    className: "",
    textContent: "",
    hidden: false,
    children: [],
    set innerHTML(val) {
      if (val === "") this.children = [];
    },
    appendChild(child) {
      this.children.push(child);
    },
    addEventListener() {},
  });

  const prevDoc = globalThis.document;
  globalThis.document = { createElement: (tag) => makeEl(tag) };
  try {
    const container = makeEl("div");
    container.hidden = true;
    const logs = [];
    const view = new InlineDialogView(container, catalogs, {
      onLog: (text) => logs.push(text),
    });

    view.open(dialogData, player);
    assert.equal(view.isActive(), true);
    assert.equal(container.hidden, false);

    const choicesWrap = container.children.find((c) => c.className === "dialog-choices");
    assert.ok(choicesWrap);
    assert.ok(choicesWrap.children[0].textContent.startsWith("1. "));
    assert.ok(choicesWrap.children[1].textContent.startsWith("2. "));

    // Out-of-range number keeps dialog open with hint
    view.handleInput("99");
    assert.equal(view.isActive(), true);
    assert.match(view.hintText, /Invalid choice/);

    // Valid number advances to node "goblins"
    view.handleInput("1");
    assert.equal(view.isActive(), true);
    assert.equal(view.runner.currentNodeId, "goblins");

    // "leave" closes the dialog
    view.handleInput("leave");
    assert.equal(view.isActive(), false);
    assert.equal(container.hidden, true);
  } finally {
    globalThis.document = prevDoc;
  }
});

test("execute returns openPanel 'slain' when player HP drops to 0", () => {
  const catalogs = loadTestCatalogs();
  const worldData = loadJson("data/worlds/starter-village/world.json");
  const buildingsData = loadJson("data/worlds/starter-village/buildings.json");
  const world = new World(worldData, buildingsData, catalogs.props, catalogs.npcs);

  const player = createPlayer({
    name: "Doomed",
    race: catalogs.races[0],
    cls: catalogs.classes[0],
    attributes: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
    skills: ["athletics"],
    itemsCatalog: catalogs.items,
  });

  // Place player adjacent to goblin-scout with 1 HP and deterministic high roll
  const goblin = world.npcs.find((n) => n.id === "goblin-scout");
  goblin.hp = 100;
  player.x = goblin.x - 1;
  player.y = goblin.y;
  player.hp = 1;

  const engine = new GameEngine({ world, player, catalogs, rng: () => 0.95 });
  const res = engine.execute("look");
  assert.equal(player.hp, 1);

  const moveRes = engine.execute("attack Goblin Scout");
  assert.equal(player.hp, 0);
  assert.equal(moveRes.openPanel, "slain");
  assert.ok(moveRes.logs.some((l) => /slain/i.test(l.text)));

  const nextRes = engine.execute("look");
  assert.equal(nextRes.openPanel, "slain");
  assert.equal(world.getCell(player.x, player.y).skull, true);
});

test("getViewportCoords centers player in an odd-sized 15x11 viewport", () => {
  const rows = getViewportCoords({ x: 2, y: 2 });
  assert.equal(rows.length, VIEWPORT_HEIGHT);
  assert.equal(rows[0].length, VIEWPORT_WIDTH);
  const center = rows[Math.floor(VIEWPORT_HEIGHT / 2)][Math.floor(VIEWPORT_WIDTH / 2)];
  assert.deepEqual(center, { x: 2, y: 2 });
  assert.deepEqual(rows[0][0], { x: 2 - 7, y: 2 - 5 });
});

test("defeating an NPC places a skull on its death cell", () => {
  const catalogs = loadTestCatalogs();
  const worldData = loadJson("data/worlds/starter-village/world.json");
  const buildingsData = loadJson("data/worlds/starter-village/buildings.json");
  const world = new World(worldData, buildingsData, catalogs.props, catalogs.npcs);
  const player = createPlayer({
    name: "Slayer",
    race: catalogs.races[0],
    cls: catalogs.classes[0],
    attributes: { STR: 18, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 },
    skills: ["athletics"],
    itemsCatalog: catalogs.items,
  });

  const goblin = world.npcs.find((n) => n.id === "goblin-scout");
  goblin.hp = 1;
  player.x = goblin.x - 1;
  player.y = goblin.y;

  const engine = new GameEngine({ world, player, catalogs, rng: () => 0.9 });
  engine.execute("attack Goblin Scout");
  assert.equal(goblin.alive, false);
  assert.equal(world.getCell(goblin.x, goblin.y).skull, true);
});

test("grantXp levels up player and spendAttributePoint updates derived stats", () => {
  const catalogs = loadTestCatalogs();
  const player = createPlayer({
    name: "Scholar",
    race: catalogs.races[0],
    cls: catalogs.classes[0],
    attributes: { STR: 12, DEX: 11, CON: 11, INT: 10, WIS: 10, CHA: 10 },
    skills: ["athletics"],
    itemsCatalog: catalogs.items,
  });

  assert.equal(xpForNextLevel(1), 100);
  const gained = grantXp(player, 120);
  assert.equal(gained, 1);
  assert.equal(player.level, 2);
  assert.equal(player.xp, 20);
  assert.equal(player.attributePoints, 1);

  const prevCon = player.attributes.CON;
  const prevHp = player.maxHp;
  const ok = spendAttributePoint(player, "CON", catalogs.items);
  assert.equal(ok, true);
  assert.equal(player.attributes.CON, prevCon + 1);
  assert.equal(player.attributePoints, 0);
  if (prevCon % 2 === 1) {
    assert.equal(player.maxHp, prevHp + 2);
  }
});

test("druid-orchard loads with outer walls, 3-sentence cells, harvestable trees, and portals", () => {
  const catalogs = loadTestCatalogs();
  const orchardData = loadJson("data/worlds/druid-orchard/world.json");
  const orchardBuildings = loadJson("data/worlds/druid-orchard/buildings.json");
  const orchard = new World(orchardData, orchardBuildings, catalogs.props, catalogs.npcs);

  // Outer perimeter is walls
  for (let x = 0; x < orchard.width; x++) {
    assert.equal(orchard.getCell(x, 0).terrain, "wall");
    assert.equal(orchard.getCell(x, orchard.height - 1).terrain, "wall");
  }
  for (let y = 0; y < orchard.height; y++) {
    assert.equal(orchard.getCell(0, y).terrain, "wall");
    assert.equal(orchard.getCell(orchard.width - 1, y).terrain, "wall");
  }

  const countSentences = (text) =>
    String(text || "")
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean).length;
  for (let y = 0; y < orchard.height; y++) {
    for (let x = 0; x < orchard.width; x++) {
      assert.ok(countSentences(orchard.getCell(x, y).description) >= 3);
    }
  }

  const player = createPlayer({
    name: "Forager",
    race: catalogs.races[0],
    cls: catalogs.classes[3],
    attributes: { STR: 10, DEX: 12, CON: 12, INT: 10, WIS: 14, CHA: 10 },
    skills: ["survival"],
    itemsCatalog: catalogs.items,
  });

  // Harvest apple tree at (3,7) from (3,6)
  player.x = 3;
  player.y = 6;
  const orchardEngine = new GameEngine({ world: orchard, player, catalogs, rng: () => 0.9 });
  const harvestRes = orchardEngine.execute("harvest apple tree");
  assert.ok(harvestRes.logs.some((l) => l.kind === "success"));
  assert.ok(player.inventory.includes("orchard-apple"));

  // Portal from starter-village (13,6) -> (14,6) transitions to druid-orchard
  const villageData = loadJson("data/worlds/starter-village/world.json");
  const villageBuildings = loadJson("data/worlds/starter-village/buildings.json");
  const village = new World(villageData, villageBuildings, catalogs.props, catalogs.npcs);
  player.x = 13;
  player.y = 6;
  const villageEngine = new GameEngine({ world: village, player, catalogs });
  const portalRes = villageEngine.execute("e");
  assert.equal(portalRes.transitionWorld?.worldId, "druid-orchard");
});

test("LogView.setLastOutput populates dedicated last command output container", () => {
  const prevDoc = globalThis.document;
  const makeNode = () => ({
    className: "",
    textContent: "",
    hidden: false,
    children: [],
    scrollTop: 0,
    scrollHeight: 0,
    set innerHTML(val) {
      if (val === "") this.children = [];
    },
    appendChild(c) {
      this.children.push(c);
    },
  });
  globalThis.document = {
    createElement: () => makeNode(),
    createTextNode: (t) => ({ textContent: t }),
  };

  try {
    const logEl = makeNode();
    const bannerEl = makeNode();
    const lastEl = makeNode();
    const view = new LogView(logEl, bannerEl, lastEl);

    view.setLastOutput("look", [
      { text: "Soft wild grass.", kind: "info", isCellDescription: true },
      { text: "You spot a glint of gold.", kind: "success" },
    ]);
    assert.equal(lastEl.hidden, false);
    assert.equal(lastEl.children.length, 2);
    assert.match(lastEl.children[0].textContent, /Last Command: > look/);
    assert.equal(lastEl.children[1].children[0].textContent, "You spot a glint of gold.");

    view.setLastOutput("n", [{ text: "Soft wild grass.", kind: "info", isCellDescription: true }]);
    assert.equal(lastEl.hidden, true);
    assert.equal(lastEl.children.length, 0);

    view.clear();
    assert.equal(lastEl.hidden, true);
    assert.equal(lastEl.children.length, 0);
  } finally {
    globalThis.document = prevDoc;
  }
});

test("guards join the fight against nearby hostile mobs", () => {
  const catalogs = loadTestCatalogs();
  const worldData = loadJson("data/worlds/starter-village/world.json");
  const buildingsData = loadJson("data/worlds/starter-village/buildings.json");
  const world = new World(worldData, buildingsData, catalogs.props, catalogs.npcs);

  const player = createPlayer({
    name: "Watcher",
    race: catalogs.races[0],
    cls: catalogs.classes[0],
    attributes: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
    skills: ["athletics"],
    itemsCatalog: catalogs.items,
  });

  const guard = world.npcs.find((n) => n.id === "wandering-guard");
  const goblin = world.npcs.find((n) => n.id === "goblin-scout");
  assert.equal(guard.role, "guard");

  // Place player nearby so NPCs are active, and place goblin adjacent to guard
  player.x = 7;
  player.y = 6;
  guard.x = 8;
  guard.y = 6;
  goblin.x = 9;
  goblin.y = 6;
  const initialGoblinHp = goblin.hp;

  const engine = new GameEngine({ world, player, catalogs, rng: () => 0.9 });
  const res = engine.execute("w"); // advances turn
  assert.ok(goblin.hp < initialGoblinHp || !goblin.alive);
  assert.ok(res.logs.some((l) => l.text.includes("Village Guard strikes Goblin Scout")));
});
