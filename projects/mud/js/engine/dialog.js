/**
 * Branching NPC dialog runner with skill/item conditions and effects.
 */
import { skillCheck } from "./combat.js";
import { grantXp } from "./game.js";

export class DialogRunner {
  constructor(dialogData, player, skillsCatalog, itemsCatalog, rng = Math.random) {
    this.data = dialogData;
    this.player = player;
    this.skillsCatalog = skillsCatalog;
    this.itemsCatalog = itemsCatalog;
    this.rng = rng;
    this.currentNodeId = dialogData.start || "root";
    this.appliedEffects = new Set();
  }

  getCurrentNode() {
    if (!this.currentNodeId) return null;
    return this.data.nodes[this.currentNodeId] || null;
  }

  isChoiceVisible(choice) {
    if (!choice.condition) return true;
    if (choice.condition.hasItem) {
      return this.player.inventory.includes(choice.condition.hasItem);
    }
    return true;
  }

  choose(index) {
    const node = this.getCurrentNode();
    if (!node) return { ended: true, logs: [] };
    const visible = (node.choices || []).filter((c) => this.isChoiceVisible(c));
    const choice = visible[index];
    if (!choice) return { ended: false, logs: [] };

    const logs = [];
    let nextId = choice.next;

    if (choice.condition?.skill) {
      const res = skillCheck(
        this.player,
        choice.condition.skill,
        choice.condition.dc,
        this.skillsCatalog,
        this.rng
      );
      logs.push(
        `[${choice.condition.skill} check: d20(${res.d20}) + ${res.mod + res.proficient} = ${res.total} vs DC ${res.dc} -> ${res.success ? "Success" : "Fail"}]`
      );
      if (!res.success && choice.failNext !== undefined) {
        nextId = choice.failNext;
      }
    }

    this.currentNodeId = nextId;
    const nextNode = this.getCurrentNode();
    if (nextNode?.effects) {
      for (let i = 0; i < nextNode.effects.length; i++) {
        const eff = nextNode.effects[i];
        const effKey = `${this.currentNodeId}:${i}`;
        if (eff.once && this.appliedEffects.has(effKey)) continue;
        this.appliedEffects.add(effKey);

        if (eff.type === "giveItem") {
          this.player.inventory.push(eff.itemId);
          const item = this.itemsCatalog.find((it) => it.id === eff.itemId);
          logs.push(`Received: ${item ? item.name : eff.itemId}`);
        } else if (eff.type === "xp") {
          const levelsGained = grantXp(this.player, eff.amount);
          logs.push(`Gained ${eff.amount} XP.`);
          if (levelsGained > 0) {
            logs.push(`Level up! You reached Level ${this.player.level} (+${levelsGained} attribute point${levelsGained > 1 ? "s" : ""}).`);
          }
        } else if (eff.type === "heal") {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + eff.amount);
          logs.push(`Restored ${eff.amount} HP.`);
        }
      }
    }

    return { ended: !nextNode, node: nextNode, logs };
  }
}
