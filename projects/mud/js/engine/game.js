/**
 * Core turn-based MUD game engine.
 */
import { attrModifier, resolveAttack, rollDice, skillCheck } from "./combat.js";
import { parseCommand } from "./parser.js";

export function createPlayer({ name, race, cls, attributes, skills, itemsCatalog }) {
  const finalAttrs = { ...attributes };
  for (const [k, v] of Object.entries(race.bonuses || {})) {
    finalAttrs[k] = (finalAttrs[k] || 10) + v;
  }

  const conMod = attrModifier(finalAttrs.CON);
  const dexMod = attrModifier(finalAttrs.DEX);
  const intMod = attrModifier(finalAttrs.INT);

  const maxHp = Math.max(8, cls.baseHp + conMod * 2);
  const maxStamina = Math.max(8, cls.baseStamina + conMod);
  const maxMana = cls.baseMana > 0 ? Math.max(0, cls.baseMana + Math.max(0, intMod) * 2) : 0;

  const inventory = [...(cls.startingItems || [])];
  const equipment = { mainHand: null, offHand: null };

  for (const itemId of inventory) {
    const item = itemsCatalog.find((i) => i.id === itemId);
    if (!item?.slot) continue;
    if (!equipment[item.slot]) {
      equipment[item.slot] = itemId;
    }
  }

  return {
    name: name || "Adventurer",
    raceId: race.id,
    raceName: race.name,
    classId: cls.id,
    className: cls.name,
    attributes: finalAttrs,
    skills: [...skills],
    spells: [...(cls.spells || [])],
    level: 1,
    xp: 0,
    attributePoints: 0,
    maxHp,
    hp: maxHp,
    maxStamina,
    stamina: maxStamina,
    maxMana,
    mana: maxMana,
    baseAc: 10 + dexMod,
    ac: computeAc(10 + dexMod, equipment, itemsCatalog),
    inventory,
    equipment,
    x: 0,
    y: 0,
    sitting: false,
  };
}

function computeAc(baseAc, equipment, itemsCatalog) {
  let ac = baseAc;
  for (const itemId of Object.values(equipment)) {
    if (!itemId) continue;
    const item = itemsCatalog.find((i) => i.id === itemId);
    if (item?.acBonus) ac += item.acBonus;
  }
  return ac;
}

export function xpForNextLevel(level) {
  return Math.max(1, level) * 100;
}

export function grantXp(player, amount) {
  player.xp = (player.xp || 0) + amount;
  let levelsGained = 0;
  while (player.xp >= xpForNextLevel(player.level)) {
    player.xp -= xpForNextLevel(player.level);
    player.level += 1;
    player.attributePoints = (player.attributePoints || 0) + 1;
    levelsGained += 1;
  }
  return levelsGained;
}

export function spendAttributePoint(player, attrKey, itemsCatalog = []) {
  if ((player.attributePoints || 0) <= 0) return false;
  if (!Object.prototype.hasOwnProperty.call(player.attributes, attrKey)) return false;

  const oldMod = attrModifier(player.attributes[attrKey]);
  player.attributes[attrKey] += 1;
  player.attributePoints -= 1;
  const newMod = attrModifier(player.attributes[attrKey]);
  const deltaMod = newMod - oldMod;

  if (attrKey === "CON" && deltaMod !== 0) {
    player.maxHp = Math.max(8, player.maxHp + deltaMod * 2);
    player.hp = Math.min(player.maxHp, player.hp + Math.max(0, deltaMod * 2));
    player.maxStamina = Math.max(8, player.maxStamina + deltaMod);
    player.stamina = Math.min(player.maxStamina, player.stamina + Math.max(0, deltaMod));
  } else if (attrKey === "DEX") {
    player.baseAc = 10 + newMod;
    player.ac = computeAc(player.baseAc, player.equipment || {}, itemsCatalog);
  } else if (attrKey === "INT" && player.maxMana > 0 && deltaMod !== 0) {
    player.maxMana = Math.max(0, player.maxMana + deltaMod * 2);
    player.mana = Math.min(player.maxMana, player.mana + Math.max(0, deltaMod * 2));
  }
  return true;
}

const COMMAND_VERBS = [
  "n", "s", "e", "w", "look", "examine", "open", "close",
  "sit", "stand", "chop", "take", "drop", "equip", "unequip",
  "use", "talk", "attack", "cast", "shout", "whisper",
  "stats", "inventory", "save", "help", "quit", "clear",
];

const TARGETED_VERBS = new Set([
  "open", "close", "sit", "chop", "take", "drop",
  "equip", "unequip", "use", "talk", "attack",
]);

function getAcceptedCommands(entity, kind) {
  if (Array.isArray(entity?.acceptedCommands)) {
    return entity.acceptedCommands;
  }
  switch (kind) {
    case "npc":
      return ["examine", "attack", "whisper", ...(entity.dialogId ? ["talk"] : [])];
    case "prop":
      return [
        "examine",
        ...(entity.openable ? ["open", "close"] : []),
        ...(entity.sittable ? ["sit"] : []),
        ...(entity.choppable ? ["chop"] : []),
      ];
    case "groundItem":
      return ["examine", "take"];
    case "invItem":
      return [
        "examine",
        "drop",
        ...(entity.slot ? ["equip", "unequip"] : []),
        ...(entity.category === "consumable" ? ["use"] : []),
      ];
    default:
      return ["examine"];
  }
}

function formatItemExamine(def) {
  const attrs = [];
  if (def.category) attrs.push(def.category);
  if (def.slot) attrs.push(def.slot);
  if (def.damage) attrs.push(`Damage: ${def.damage}`);
  if (def.attackAttr) attrs.push(`Attack: ${def.attackAttr}`);
  if (def.acBonus) attrs.push(`AC +${def.acBonus}`);
  if (def.heal) attrs.push(`Heal: ${def.heal}`);
  if (def.manaRestore) attrs.push(`Mana: ${def.manaRestore}`);
  if (Array.isArray(def.tags) && def.tags.length > 0) {
    attrs.push(`Tags: ${def.tags.join(", ")}`);
  }
  const attrText = attrs.length > 0 ? ` (${attrs.join(", ")})` : "";
  return `${def.name}${attrText}: ${def.description}`;
}

export class GameEngine {
  constructor({ world, player, catalogs, rng = Math.random }) {
    this.world = world;
    this.player = player;
    this.catalogs = catalogs;
    this.rng = rng;
    this.turn = 0;

    if (this.player.x === 0 && this.player.y === 0) {
      this.player.x = world.spawn.x;
      this.player.y = world.spawn.y;
    }
  }

  getItemDef(itemId) {
    return this.catalogs.items.find((i) => i.id === itemId) || null;
  }

  getEquippedWeapon() {
    if (!this.player.equipment.mainHand) return null;
    return this.getItemDef(this.player.equipment.mainHand);
  }

  getSuggestions(rawInput) {
    const raw = String(rawInput || "");
    const trimmedLeft = raw.trimStart();
    if (!trimmedLeft) return [];

    const spaceIdx = trimmedLeft.indexOf(" ");
    if (spaceIdx === -1) {
      const q = trimmedLeft.toLowerCase();
      return COMMAND_VERBS.filter((v) => v.startsWith(q) && v !== q)
        .slice(0, 10)
        .map((v) => ({ label: v, fill: `${v} `, kind: "command" }));
    }

    const verb = trimmedLeft.slice(0, spaceIdx);
    const partial = trimmedLeft.slice(spaceIdx + 1).trim().toLowerCase();
    const candidates = [];
    const seen = new Set();

    const add = (label, kind) => {
      const key = label.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      if (!partial || key.includes(partial)) {
        candidates.push({ label, fill: `${verb} ${label}`, kind });
      }
    };

    for (const npc of this.world.getNearbyNpcs(this.player.x, this.player.y, 3)) {
      add(npc.name, npc.aggressiveness === "hostile" ? "hostile" : "character");
    }
    for (const cell of this.world.getAdjacentCells(this.player.x, this.player.y)) {
      for (const prop of cell.props) {
        add(prop.name, "object");
      }
    }
    const here = this.world.getCell(this.player.x, this.player.y);
    for (const entry of here?.items || []) {
      const id = typeof entry === "string" ? entry : entry.id;
      add(this.getItemDef(id)?.name || id, "item");
    }
    for (const id of this.player.inventory) {
      add(this.getItemDef(id)?.name || id, "item");
    }
    for (const spell of this.player.spells || []) {
      add(spell.name, "spell");
    }

    return candidates.slice(0, 14);
  }

  #resolveTargetEntity(targetName) {
    const q = targetName.toLowerCase();
    const npc = this.world
      .getNearbyNpcs(this.player.x, this.player.y, 3)
      .find((n) => n.name.toLowerCase().includes(q));
    if (npc) {
      return { kind: "npc", entity: npc, name: npc.name, accepted: getAcceptedCommands(npc, "npc") };
    }

    const prop = this.world
      .getAdjacentCells(this.player.x, this.player.y)
      .flatMap((c) => c.props)
      .find((p) => p.name.toLowerCase().includes(q));
    if (prop) {
      return { kind: "prop", entity: prop, name: prop.name, accepted: getAcceptedCommands(prop, "prop") };
    }

    const here = this.world.getCell(this.player.x, this.player.y);
    for (const entry of here?.items || []) {
      const id = typeof entry === "string" ? entry : entry.id;
      const def = this.getItemDef(id);
      const name = def?.name || id;
      if (name.toLowerCase().includes(q)) {
        return { kind: "groundItem", entity: def || { id }, name, accepted: getAcceptedCommands(def, "groundItem") };
      }
    }

    for (const id of this.player.inventory) {
      const def = this.getItemDef(id);
      const name = def?.name || id;
      if (name.toLowerCase().includes(q)) {
        return { kind: "invItem", entity: def || { id }, name, accepted: getAcceptedCommands(def, "invItem") };
      }
    }

    return null;
  }

  #checkTargetAccepts(cmd, result) {
    const resolved = this.#resolveTargetEntity(cmd.target);
    if (!resolved) {
      result.logs.push({ text: `You don't see "${cmd.target}" here.`, kind: "warn" });
      return false;
    }
    if (!resolved.accepted.includes(cmd.type)) {
      result.logs.push({ text: `You cannot ${cmd.type} ${resolved.name}.`, kind: "warn" });
      return false;
    }
    return true;
  }

  describeCurrentCell() {
    const cell = this.world.getCell(this.player.x, this.player.y);
    if (!cell) return "You stand in an endless void.";
    const lines = [];
    const header = cell.buildingName
      ? `[[location:${cell.buildingName}]]`
      : `[[location:${this.world.name}]]`;
    lines.push(`${header} (${cell.x}, ${cell.y}) — ${cell.description}`);

    const nearbyProps = [];
    for (const c of this.world.getAdjacentCells(cell.x, cell.y)) {
      for (const p of c.props) {
        if (c.x === cell.x && c.y === cell.y) {
          nearbyProps.push(`[[object:${p.name}]] (here)`);
        } else if (p.openable || p.choppable || p.sittable || p.passable === false) {
          const state = p.openable ? (p.open ? "open" : "closed") : "";
          nearbyProps.push(`[[object:${p.name}]]${state ? ` [${state}]` : ""}`);
        }
      }
    }
    if (nearbyProps.length) {
      lines.push(`Nearby: ${nearbyProps.join(", ")}.`);
    }
    if (cell.items.length) {
      const names = cell.items.map((entry) => {
        const itemId = typeof entry === "string" ? entry : entry.id;
        return `[[item:${this.getItemDef(itemId)?.name || itemId}]]`;
      });
      lines.push(`On the ground: ${names.join(", ")}.`);
    }
    const npcs = this.world.getNearbyNpcs(cell.x, cell.y, 1);
    if (npcs.length) {
      lines.push(
        `Characters nearby: ${npcs
          .map((n) => {
            const tag = n.aggressiveness === "hostile" ? "hostile" : "character";
            return `[[${tag}:${n.name}]] (${n.aggressiveness}, ${n.hp}/${n.maxHp} HP)`;
          })
          .join(", ")}.`
      );
    }
    const exits = [];
    for (const [dir, dx, dy] of [
      ["north", 0, -1],
      ["south", 0, 1],
      ["east", 1, 0],
      ["west", -1, 0],
    ]) {
      const adj = this.world.getCell(cell.x + dx, cell.y + dy);
      if (!adj) continue;
      if (this.world.isPassable(adj.x, adj.y)) {
        exits.push(dir);
      } else {
        const closedDoor = adj.props.find((p) => p.openable && !p.open);
        if (closedDoor) exits.push(`${dir} [closed door]`);
      }
    }
    if (exits.length) {
      lines.push(`Exits: ${exits.join(", ")}.`);
    }
    return lines.join("\n");
  }

  execute(rawInput) {
    if (this.player.hp <= 0) {
      return {
        logs: [{ text: "You have fallen! Start a new game to continue.", kind: "danger" }],
        sounds: [],
        openPanel: "slain",
        turnAdvanced: false,
      };
    }

    const cmd = parseCommand(rawInput);
    const result = {
      logs: [],
      sounds: [],
      openPanel: null,
      startDialog: null,
      clearLog: false,
      turnAdvanced: false,
    };

    if (TARGETED_VERBS.has(cmd.type) && cmd.target && !this.#checkTargetAccepts(cmd, result)) {
      return result;
    }

    switch (cmd.type) {
      case "empty":
        return result;
      case "clear":
        result.clearLog = true;
        return result;
      case "help":
        result.openPanel = "help";
        result.sounds.push("ui");
        return result;
      case "stats":
        this.#handleStats(result);
        return result;
      case "inventory":
        this.#handleInventory(result);
        return result;
      case "save":
        result.openPanel = "save";
        return result;
      case "quit":
        result.openPanel = "quit";
        result.sounds.push("ui");
        return result;
      case "look":
        result.logs.push({ text: this.describeCurrentCell(), kind: "info", isCellDescription: true });
        return result;
      case "move":
        this.#handleMove(cmd, result);
        break;
      case "sit":
        this.#handleSit(cmd, result);
        break;
      case "stand":
        this.#handleStand(result);
        break;
      case "open":
      case "close":
        this.#handleDoor(cmd, result);
        break;
      case "chop":
      case "harvest":
        this.#handleAction(cmd.type, cmd, result);
        break;
      case "enter":
        this.#handleEnter(result);
        return result;
      case "take":
        this.#handleTake(cmd, result);
        break;
      case "drop":
        this.#handleDrop(cmd, result);
        break;
      case "equip":
        this.#handleEquip(cmd, result);
        break;
      case "unequip":
        this.#handleUnequip(cmd, result);
        break;
      case "use":
        this.#handleUse(cmd, result);
        break;
      case "examine":
        this.#handleExamine(cmd, result);
        break;
      case "talk":
        this.#handleTalk(cmd, result);
        break;
      case "attack":
        this.#handleAttack(cmd, result);
        break;
      case "cast":
        this.#handleCast(cmd, result);
        break;
      case "shout":
        this.#handleShout(cmd, result);
        break;
      case "whisper":
        this.#handleWhisper(cmd, result);
        break;
      default:
        result.logs.push({
          text: `Unknown command "${cmd.raw}". Type "help" to view all commands.`,
          kind: "warn",
        });
        return result;
    }

    if (result.transitionWorld) {
      return result;
    }

    if (result.turnAdvanced) {
      this.turn += 1;
      if (this.player.sitting) {
        this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 2);
      } else {
        this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 1);
      }
      this.#runNearbyNpcTurns(result);
      this.#decayGroundItems(result);
    }

    if (this.player.hp <= 0) {
      const pCell = this.world.getCell(this.player.x, this.player.y);
      if (pCell) pCell.skull = true;
      result.openPanel = "slain";
      result.logs.push({ text: "You have been slain!", kind: "danger" });
    }

    return result;
  }

  #handleMove(cmd, result) {
    if (this.player.sitting) {
      this.player.sitting = false;
      result.logs.push({ text: "You stand up from the chair.", kind: "system" });
    }

    const nx = this.player.x + cmd.dx;
    const ny = this.player.y + cmd.dy;
    const targetCell = this.world.getCell(nx, ny);

    if (!targetCell) {
      result.logs.push({ text: "You cannot go beyond the edge of the map.", kind: "warn" });
      return;
    }

    const npc = this.world.getNpcAt(nx, ny);
    if (npc) {
      result.logs.push({
        text: `${npc.name} stands in your way. Try "talk ${npc.name}" or "attack ${npc.name}".`,
        kind: "warn",
      });
      return;
    }

    if (!this.world.isPassable(nx, ny)) {
      const closedDoor = targetCell.props.find((p) => p.openable && !p.open);
      if (closedDoor) {
        result.logs.push({ text: `The ${closedDoor.name} is closed. Type "open door".`, kind: "warn" });
      } else {
        result.logs.push({ text: targetCell.description || "Your path is blocked.", kind: "warn" });
      }
      return;
    }

    this.player.x = nx;
    this.player.y = ny;
    result.sounds.push("step");
    result.turnAdvanced = true;
    result.logs.push({ text: this.describeCurrentCell(), kind: "info", isCellDescription: true });

    this.#triggerActivator(targetCell, result);
  }

  #triggerActivator(cell, result) {
    const act = cell.activator;
    if (!act || (act.once && act.triggered)) return;
    act.triggered = true;

    if (act.sound) result.sounds.push(act.sound);

    if (act.type === "trap") {
      const check = skillCheck(this.player, "perception", act.dc || 12, this.catalogs.skills, this.rng);
      if (check.success) {
        result.logs.push({
          text: `${act.message} (Perception ${check.total} vs DC ${check.dc}: You spot and dodge it!)`,
          kind: "success",
        });
      } else {
        const dmg = rollDice(act.damage || "1d4", this.rng).total;
        this.player.hp = Math.max(0, this.player.hp - dmg);
        result.logs.push({
          text: `${act.message} You take ${dmg} damage! (${this.player.hp}/${this.player.maxHp} HP)`,
          kind: "danger",
        });
      }
    } else if (act.type === "light") {
      cell.lit = true;
      result.logs.push({ text: act.message, kind: "success" });
    } else if (act.type === "spawn_npc") {
      const tpl = this.catalogs.npcs.find((n) => n.id === act.npcId);
      if (tpl && !this.world.getNpcAt(act.x, act.y)) {
        this.world.spawnNpc(tpl, act.x, act.y);
      }
      result.logs.push({ text: act.message, kind: "danger" });
    } else if (act.type === "portal") {
      result.transitionWorld = {
        worldId: act.targetWorld,
        spawn: act.targetSpawn,
        message: act.message,
      };
    } else if (act.message) {
      result.logs.push({ text: act.message, kind: "info" });
    }
  }

  #handleSit(cmd, result) {
    const cell = this.world.getCell(this.player.x, this.player.y);
    const chair = cell?.props.find(
      (p) => p.sittable && (!cmd.target || p.name.toLowerCase().includes(cmd.target.toLowerCase()))
    );
    if (!chair) {
      result.logs.push({ text: "There is nothing to sit on right here.", kind: "warn" });
      return;
    }
    this.player.sitting = true;
    this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 3);
    result.sounds.push("sit");
    result.turnAdvanced = true;
    result.logs.push({
      text: `You sit on the ${chair.name}, resting your legs (+stamina).`,
      kind: "success",
    });
  }

  #handleStand(result) {
    if (!this.player.sitting) {
      result.logs.push({ text: "You are already standing.", kind: "system" });
      return;
    }
    this.player.sitting = false;
    result.turnAdvanced = true;
    result.logs.push({ text: "You rise to your feet.", kind: "system" });
  }

  #handleDoor(cmd, result) {
    const wantOpen = cmd.type === "open";
    const adj = this.world.getAdjacentCells(this.player.x, this.player.y);
    const doorCell = adj.find((c) =>
      c.props.some(
        (p) => p.openable && (!cmd.target || p.name.toLowerCase().includes(cmd.target.toLowerCase()))
      )
    );
    if (!doorCell) {
      result.logs.push({ text: "There is no door nearby.", kind: "warn" });
      return;
    }
    const door = doorCell.props.find((p) => p.openable);
    if (door.open === wantOpen) {
      result.logs.push({ text: `The ${door.name} is already ${wantOpen ? "open" : "closed"}.`, kind: "system" });
      return;
    }
    if (!wantOpen && doorCell.x === this.player.x && doorCell.y === this.player.y) {
      result.logs.push({ text: "Step out of the doorway before closing it.", kind: "warn" });
      return;
    }
    door.open = wantOpen;
    result.sounds.push("door");
    result.turnAdvanced = true;
    result.logs.push({
      text: `You ${wantOpen ? "open" : "close"} the ${door.name}.`,
      kind: "success",
    });
  }

  #handleEnter(result) {
    const cell = this.world.getCell(this.player.x, this.player.y);
    const act = cell?.activator;
    if (act?.type === "portal") {
      if (act.sound) result.sounds.push(act.sound);
      result.transitionWorld = {
        worldId: act.targetWorld,
        spawn: act.targetSpawn,
        message: act.message,
      };
      return;
    }
    result.logs.push({ text: "There is no portal or trailhead here to enter.", kind: "warn" });
  }

  #handleAction(verb, cmd, result) {
    const actionDef = this.catalogs.actions.find((a) => a.verb === verb);
    if (!actionDef) return;

    const adj = this.world.getAdjacentCells(this.player.x, this.player.y);
    const targetCell = adj.find((c) => c.props.some((p) => p.type === actionDef.targetProp));
    if (!targetCell) {
      result.logs.push({
        text: verb === "harvest" ? "There is no fruit tree nearby to harvest." : "There is no tree nearby to chop.",
        kind: "warn",
      });
      return;
    }

    if (actionDef.requiresTag) {
      const hasTool = this.player.inventory.some((id) =>
        this.getItemDef(id)?.tags?.includes(actionDef.requiresTag)
      );
      if (!hasTool) {
        result.logs.push({ text: `You need a ${actionDef.requiresTag} in your inventory to ${verb} this.`, kind: "warn" });
        return;
      }
    }

    if (this.player.stamina < actionDef.staminaCost) {
      result.logs.push({ text: "You are too exhausted! Rest or sit on a chair.", kind: "warn" });
      return;
    }

    this.player.stamina -= actionDef.staminaCost;
    result.sounds.push(actionDef.sound || "chop");
    result.turnAdvanced = true;

    const check = skillCheck(
      this.player,
      actionDef.skill,
      actionDef.dc,
      this.catalogs.skills,
      this.rng
    );
    const skillName = this.catalogs.skills.find((s) => s.id === actionDef.skill)?.name || actionDef.skill;
    if (check.success) {
      if (actionDef.replaceTerrain) {
        targetCell.props = targetCell.props.filter((p) => p.type !== actionDef.targetProp);
        targetCell.terrain = "grass";
        targetCell.passable = true;
        targetCell.description =
          "A freshly cut tree stump sits in the grass, pale rings of heartwood gleaming with sticky sap. Woodchips and torn bark scatter across the trampled earth around its base. Sunlight now pours unhindered into the small gap in the canopy above.";
      }
      if (actionDef.rewardItem) {
        this.player.inventory.push(actionDef.rewardItem);
      }
      result.logs.push({
        text: `${actionDef.successText} (${skillName} ${check.total} vs DC ${check.dc})`,
        kind: "success",
      });
    } else {
      result.logs.push({
        text: `${actionDef.failText} (${skillName} ${check.total} vs DC ${check.dc})`,
        kind: "warn",
      });
    }
  }

  #handleTake(cmd, result) {
    const cell = this.world.getCell(this.player.x, this.player.y);
    if (!cell.items.length) {
      result.logs.push({ text: "There is nothing here to take.", kind: "warn" });
      return;
    }
    const idx = cmd.target
      ? cell.items.findIndex((entry) => {
          const id = typeof entry === "string" ? entry : entry.id;
          return (this.getItemDef(id)?.name || id).toLowerCase().includes(cmd.target.toLowerCase());
        })
      : 0;
    if (idx === -1) {
      result.logs.push({ text: `No "${cmd.target}" found here.`, kind: "warn" });
      return;
    }
    const [entry] = cell.items.splice(idx, 1);
    const itemId = typeof entry === "string" ? entry : entry.id;
    this.player.inventory.push(itemId);
    const def = this.getItemDef(itemId);
    result.sounds.push("ui");
    result.turnAdvanced = true;
    result.logs.push({ text: `Picked up [[item:${def?.name || itemId}]].`, kind: "success" });
  }

  #handleDrop(cmd, result) {
    if (!cmd.target) {
      result.logs.push({ text: "Drop what?", kind: "warn" });
      return;
    }
    const idx = this.player.inventory.findIndex((id) =>
      (this.getItemDef(id)?.name || id).toLowerCase().includes(cmd.target.toLowerCase())
    );
    if (idx === -1) {
      result.logs.push({ text: `You don't have "${cmd.target}".`, kind: "warn" });
      return;
    }
    const [itemId] = this.player.inventory.splice(idx, 1);
    for (const slot of Object.keys(this.player.equipment)) {
      if (this.player.equipment[slot] === itemId && !this.player.inventory.includes(itemId)) {
        this.player.equipment[slot] = null;
      }
    }
    this.player.ac = computeAc(this.player.baseAc, this.player.equipment, this.catalogs.items);
    this.world.getCell(this.player.x, this.player.y).items.push({ id: itemId, ttl: 10 });
    result.turnAdvanced = true;
    result.logs.push({
      text: `Dropped [[item:${this.getItemDef(itemId)?.name || itemId}]] (stays on ground up to 10 turns).`,
      kind: "system",
    });
  }

  #handleEquip(cmd, result) {
    if (!cmd.target) {
      result.logs.push({ text: "Equip what?", kind: "warn" });
      return;
    }
    const itemId = this.player.inventory.find((id) =>
      (this.getItemDef(id)?.name || id).toLowerCase().includes(cmd.target.toLowerCase())
    );
    const def = itemId ? this.getItemDef(itemId) : null;
    if (!def || !def.slot) {
      result.logs.push({ text: `Cannot equip "${cmd.target}".`, kind: "warn" });
      return;
    }
    this.player.equipment[def.slot] = itemId;
    this.player.ac = computeAc(this.player.baseAc, this.player.equipment, this.catalogs.items);
    result.sounds.push("ui");
    result.logs.push({ text: `Equipped ${def.name} (${def.slot}).`, kind: "success" });
  }

  #handleUnequip(cmd, result) {
    if (!cmd.target) {
      result.logs.push({ text: "Unequip what?", kind: "warn" });
      return;
    }
    const targetLower = cmd.target.toLowerCase();
    for (const [slot, itemId] of Object.entries(this.player.equipment)) {
      if (!itemId) continue;
      const def = this.getItemDef(itemId);
      if ((def?.name || itemId).toLowerCase().includes(targetLower)) {
        this.player.equipment[slot] = null;
        this.player.ac = computeAc(this.player.baseAc, this.player.equipment, this.catalogs.items);
        result.sounds.push("ui");
        result.logs.push({ text: `Unequipped ${def?.name || itemId} (${slot}).`, kind: "system" });
        return;
      }
    }
    result.logs.push({ text: `"${cmd.target}" is not currently equipped.`, kind: "warn" });
  }

  #handleUse(cmd, result) {
    if (!cmd.target) {
      result.logs.push({ text: "Use what?", kind: "warn" });
      return;
    }
    const idx = this.player.inventory.findIndex((id) =>
      (this.getItemDef(id)?.name || id).toLowerCase().includes(cmd.target.toLowerCase())
    );
    const itemId = idx >= 0 ? this.player.inventory[idx] : null;
    const def = itemId ? this.getItemDef(itemId) : null;
    if (!def || def.category !== "consumable") {
      result.logs.push({ text: `You cannot use "${cmd.target}".`, kind: "warn" });
      return;
    }
    this.player.inventory.splice(idx, 1);
    result.turnAdvanced = true;
    result.sounds.push("spell");
    if (def.heal) {
      const amt = rollDice(def.heal, this.rng).total;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + amt);
      result.logs.push({ text: `You drink ${def.name} and recover ${amt} HP.`, kind: "success" });
    }
    if (def.manaRestore) {
      const amt = rollDice(def.manaRestore, this.rng).total;
      this.player.mana = Math.min(this.player.maxMana, this.player.mana + amt);
      result.logs.push({ text: `You drink ${def.name} and restore ${amt} Mana.`, kind: "success" });
    }
  }

  #handleExamine(cmd, result) {
    if (!cmd.target) {
      result.logs.push({ text: this.describeCurrentCell(), kind: "info" });
      return;
    }
    const t = cmd.target.toLowerCase();
    const npc = this.world
      .getNearbyNpcs(this.player.x, this.player.y, 3)
      .find((n) => n.name.toLowerCase().includes(t));
    if (npc) {
      result.logs.push({
        text: `${npc.name} (${npc.race}, ${npc.hp}/${npc.maxHp} HP, AC ${npc.ac}): ${npc.description}`,
        kind: "info",
      });
      return;
    }
    const prop = this.world
      .getAdjacentCells(this.player.x, this.player.y)
      .flatMap((c) => c.props)
      .find((p) => p.name.toLowerCase().includes(t));
    if (prop) {
      result.logs.push({ text: `${prop.name}: ${prop.description}`, kind: "info" });
      return;
    }
    const itemId = this.player.inventory.find((id) =>
      (this.getItemDef(id)?.name || id).toLowerCase().includes(t)
    );
    if (itemId) {
      const def = this.getItemDef(itemId);
      result.logs.push({ text: formatItemExamine(def), kind: "info" });
      return;
    }
    const groundItem = this.world
      .getCell(this.player.x, this.player.y)
      ?.items?.find((g) => (this.getItemDef(g.id)?.name || g.id).toLowerCase().includes(t));
    if (groundItem) {
      const def = this.getItemDef(groundItem.id);
      if (def) {
        result.logs.push({ text: formatItemExamine(def), kind: "info" });
        return;
      }
    }
    result.logs.push({ text: `You see no "${cmd.target}" nearby.`, kind: "warn" });
  }

  #handleStats(result) {
    const p = this.player;
    const neededXp = xpForNextLevel(p.level);
    const pts = p.attributePoints || 0;
    const ptsText = pts > 0 ? ` | Unspent Points: ${pts}` : "";
    const manaText = p.maxMana ? ` | Mana: ${p.mana}/${p.maxMana}` : "";

    result.logs.push({
      text: `${p.name} (${p.raceName} ${p.className}) — Level ${p.level} | XP: ${p.xp}/${neededXp} | AC: ${p.ac}${ptsText}`,
      kind: "info",
    });
    result.logs.push({
      text: `HP: ${p.hp}/${p.maxHp} | Stamina: ${p.stamina}/${p.maxStamina}${manaText}`,
      kind: "info",
    });

    const attrs = Object.entries(p.attributes)
      .map(([k, v]) => {
        const m = attrModifier(v);
        return `${k}: ${v} (${m >= 0 ? `+${m}` : m})`;
      })
      .join(", ");
    result.logs.push({ text: `Attributes: ${attrs}`, kind: "info" });

    const skills = p.skills?.length ? p.skills.join(", ") : "None";
    result.logs.push({ text: `Skills: ${skills}`, kind: "info" });

    if (p.spells?.length) {
      const spells = p.spells.map((s) => `${s.name} (${s.manaCost} MP)`).join(", ");
      result.logs.push({ text: `Spells: ${spells}`, kind: "info" });
    }
  }

  #handleInventory(result) {
    if (!this.player.inventory.length) {
      result.logs.push({ text: "Your inventory is empty.", kind: "info" });
      return;
    }
    const seenEquipped = new Set();
    const entries = this.player.inventory.map((itemId) => {
      const def = this.getItemDef(itemId);
      const name = def?.name || itemId;
      const isEquipped =
        Boolean(def?.slot) &&
        this.player.equipment[def.slot] === itemId &&
        !seenEquipped.has(def.slot);
      if (isEquipped) seenEquipped.add(def.slot);
      return `[[item:${name}]]${isEquipped ? ` (equipped: ${def.slot})` : ""}`;
    });
    result.logs.push({ text: `Inventory: ${entries.join(", ")}.`, kind: "info" });
  }

  #handleTalk(cmd, result) {
    const nearby = this.world.getNearbyNpcs(this.player.x, this.player.y, 2);
    const npc = cmd.target
      ? nearby.find((n) => n.name.toLowerCase().includes(cmd.target.toLowerCase()))
      : nearby.find((n) => n.dialogId);
    if (!npc) {
      result.logs.push({ text: "No one nearby to talk to.", kind: "warn" });
      return;
    }
    if (!npc.dialogId) {
      result.logs.push({ text: `${npc.name} grunts and says nothing.`, kind: "system" });
      return;
    }
    result.startDialog = npc.dialogId;
    result.sounds.push("ui");
  }

  #handleAttack(cmd, result) {
    const nearby = this.world.getNearbyNpcs(this.player.x, this.player.y, 1);
    const target = cmd.target
      ? nearby.find((n) => n.name.toLowerCase().includes(cmd.target.toLowerCase()))
      : nearby.find((n) => n.aggressiveness === "hostile") || nearby[0];

    if (!target) {
      result.logs.push({ text: "No target in melee range (adjacent cell).", kind: "warn" });
      return;
    }

    const weapon = this.getEquippedWeapon();
    const atk = resolveAttack(this.player, target, weapon, this.rng);
    result.turnAdvanced = true;

    if (target.aggressiveness === "neutral") {
      target.aggressiveness = "hostile";
    }

    if (atk.hit) {
      target.hp = Math.max(0, target.hp - atk.damage);
      result.sounds.push("hit");
      result.logs.push({
        text: `You strike ${target.name} with ${weapon?.name || "your fists"} for ${atk.damage} damage!${atk.isCrit ? " CRITICAL!" : ""} ${target.name} (${target.hp}/${target.maxHp} HP)`,
        kind: "success",
      });
      if (target.hp <= 0) {
        this.#handleNpcDefeated(target, result);
      }
    } else {
      result.sounds.push("miss");
      result.logs.push({
        text: `You swing at ${target.name} with ${weapon?.name || "your fists"} and miss! ${target.name} (${target.hp}/${target.maxHp} HP)`,
        kind: "warn",
      });
    }
  }

  #handleCast(cmd, result) {
    const spell = this.player.spells.find((s) =>
      s.id.includes(cmd.spell) || s.name.toLowerCase().includes(cmd.spell)
    );
    if (!spell) {
      result.logs.push({ text: `You don't know the spell "${cmd.spell || "?"}".`, kind: "warn" });
      return;
    }
    if (this.player.mana < spell.manaCost) {
      result.logs.push({ text: `Not enough mana (need ${spell.manaCost}, have ${this.player.mana}).`, kind: "warn" });
      return;
    }

    if (spell.heal) {
      this.player.mana -= spell.manaCost;
      const amt = rollDice(spell.heal, this.rng).total;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + amt);
      result.sounds.push("spell");
      result.turnAdvanced = true;
      result.logs.push({ text: `You cast ${spell.name}, restoring ${amt} HP!`, kind: "success" });
      return;
    }

    const inRange = this.world.getNearbyNpcs(this.player.x, this.player.y, spell.range || 3);
    const target = cmd.target
      ? inRange.find((n) => n.name.toLowerCase().includes(cmd.target.toLowerCase()))
      : inRange.find((n) => n.aggressiveness === "hostile") || inRange[0];

    if (!target) {
      result.logs.push({ text: "No valid target within spell range.", kind: "warn" });
      return;
    }

    this.player.mana -= spell.manaCost;
    const dmg = rollDice(spell.damage, this.rng).total + Math.max(0, attrModifier(this.player.attributes.INT));
    target.hp = Math.max(0, target.hp - dmg);
    if (target.aggressiveness === "neutral") target.aggressiveness = "hostile";
    result.sounds.push("spell");
    result.turnAdvanced = true;
    result.logs.push({
      text: `You cast ${spell.name} at ${target.name} for ${dmg} arcane damage! ${target.name} (${target.hp}/${target.maxHp} HP)`,
      kind: "success",
    });
    if (target.hp <= 0) {
      this.#handleNpcDefeated(target, result);
    }
  }

  #handleNpcDefeated(npc, result, { grantXpToPlayer = true } = {}) {
    npc.alive = false;
    const cell = this.world.getCell(npc.x, npc.y);
    if (cell) cell.skull = true;
    for (const lootId of npc.loot || []) {
      cell?.items.push({ id: lootId, ttl: 10 });
    }
    if (grantXpToPlayer) {
      const gainedXp = npc.xp || 20;
      const levelsGained = grantXp(this.player, gainedXp);
      result.logs.push({
        text: `${npc.name} is defeated! (+${gainedXp} XP)`,
        kind: "success",
      });
      if (levelsGained > 0) {
        result.logs.push({
          text: `Level up! You reached Level ${this.player.level} (+${levelsGained} attribute point${levelsGained > 1 ? "s" : ""}).`,
          kind: "success",
        });
      }
    } else {
      result.logs.push({
        text: `${npc.name} is defeated!`,
        kind: "info",
      });
    }
  }

  #handleShout(cmd, result) {
    if (!cmd.message) {
      result.logs.push({ text: "Shout what?", kind: "warn" });
      return;
    }
    result.sounds.push("shout");
    result.turnAdvanced = true;
    result.logs.push({ text: `You shout: "${cmd.message.toUpperCase()}"`, kind: "info" });
    for (const n of this.world.getNearbyNpcs(this.player.x, this.player.y, 6)) {
      if (n.aggressiveness === "hostile") n.alerted = true;
    }
  }

  #handleWhisper(cmd, result) {
    if (!cmd.target || !cmd.message) {
      result.logs.push({ text: "Usage: whisper <target> <message>", kind: "warn" });
      return;
    }
    const nearby = this.world.getNearbyNpcs(this.player.x, this.player.y, 1);
    const npc = nearby.find((n) => n.name.toLowerCase().includes(cmd.target.toLowerCase()));
    if (!npc) {
      result.logs.push({ text: `${cmd.target} is not close enough to hear a whisper.`, kind: "warn" });
      return;
    }
    result.turnAdvanced = true;
    result.logs.push({ text: `You whisper to ${npc.name}: "${cmd.message}"`, kind: "system" });
  }

  #moveNpcToward(npc, targetX, targetY) {
    const dx = Math.sign(targetX - npc.x);
    const dy = Math.sign(targetY - npc.y);
    const candidates =
      Math.abs(targetX - npc.x) >= Math.abs(targetY - npc.y)
        ? [
            [npc.x + dx, npc.y],
            [npc.x, npc.y + dy],
          ]
        : [
            [npc.x, npc.y + dy],
            [npc.x + dx, npc.y],
          ];
    for (const [tx, ty] of candidates) {
      if ((tx !== this.player.x || ty !== this.player.y) && this.world.isPassable(tx, ty)) {
        npc.x = tx;
        npc.y = ty;
        return true;
      }
    }
    return false;
  }

  #runNearbyNpcTurns(result) {
    const activeNpcs = this.world.getNearbyNpcs(this.player.x, this.player.y, 6);
    const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

    for (const npc of activeNpcs) {
      if (!npc.alive) continue;

      if (npc.role === "guard" && npc.aggressiveness !== "hostile") {
        const hostiles = this.world.npcs
          .filter((h) => h.alive && h.aggressiveness === "hostile" && dist(npc, h) <= 5)
          .sort((a, b) => dist(npc, a) - dist(npc, b));
        const target = hostiles[0];
        if (!target) continue;

        if (dist(npc, target) === 1) {
          const atk = resolveAttack(npc, target, null, this.rng);
          if (atk.hit) {
            target.hp = Math.max(0, target.hp - atk.damage);
            result.sounds.push("hit");
            result.logs.push({
              text: `${npc.name} strikes ${target.name} for ${atk.damage} damage! ${target.name} (${target.hp}/${target.maxHp} HP)`,
              kind: "info",
            });
            if (target.hp <= 0) {
              this.#handleNpcDefeated(target, result, { grantXpToPlayer: false });
            }
          } else {
            result.logs.push({ text: `${npc.name} swings at ${target.name} and misses.`, kind: "system" });
          }
        } else {
          this.#moveNpcToward(npc, target.x, target.y);
        }
        continue;
      }

      if (npc.aggressiveness !== "hostile") continue;

      const nearbyGuards = this.world.npcs
        .filter((g) => g.alive && g.role === "guard" && g.aggressiveness !== "hostile" && dist(npc, g) <= 5)
        .sort((a, b) => dist(npc, a) - dist(npc, b));
      const playerDist = dist(npc, this.player);
      const guard = nearbyGuards[0];
      const target = guard && dist(npc, guard) < playerDist ? guard : this.player;
      const targetDist = dist(npc, target);

      if (targetDist === 1) {
        const atk = resolveAttack(npc, target, null, this.rng);
        if (target === this.player) {
          if (atk.hit) {
            this.player.hp = Math.max(0, this.player.hp - atk.damage);
            result.sounds.push("hit");
            result.logs.push({
              text: `${npc.name} strikes you for ${atk.damage} damage! (${this.player.hp}/${this.player.maxHp} HP)`,
              kind: "danger",
            });
          } else {
            result.logs.push({ text: `${npc.name} lunges at you and misses.`, kind: "system" });
          }
        } else {
          if (atk.hit) {
            target.hp = Math.max(0, target.hp - atk.damage);
            result.sounds.push("hit");
            result.logs.push({
              text: `${npc.name} strikes ${target.name} for ${atk.damage} damage! ${target.name} (${target.hp}/${target.maxHp} HP)`,
              kind: "system",
            });
            if (target.hp <= 0) {
              this.#handleNpcDefeated(target, result, { grantXpToPlayer: false });
            }
          } else {
            result.logs.push({ text: `${npc.name} lunges at ${target.name} and misses.`, kind: "system" });
          }
        }
      } else if (targetDist <= 5) {
        this.#moveNpcToward(npc, target.x, target.y);
      }
    }
  }

  #decayGroundItems(result) {
    for (let y = 0; y < this.world.height; y++) {
      for (let x = 0; x < this.world.width; x++) {
        const cell = this.world.getCell(x, y);
        if (!cell.items.length) continue;
        const kept = [];
        for (const entry of cell.items) {
          if (typeof entry === "string" || entry.ttl === null || entry.ttl === undefined) {
            kept.push(entry);
            continue;
          }
          const nextTtl = entry.ttl - 1;
          if (nextTtl > 0) {
            kept.push({ ...entry, ttl: nextTtl });
          } else if (x === this.player.x && y === this.player.y) {
            const name = this.getItemDef(entry.id)?.name || entry.id;
            result.logs.push({ text: `[[item:${name}]] on the ground vanishes.`, kind: "system" });
          }
        }
        cell.items = kept;
      }
    }
  }
}
