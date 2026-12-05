/**
 * Closable modal windows for Stats, Inventory/Equipment, Commands Help, and Game Menu.
 */
import { attrModifier } from "../engine/combat.js";
import { spendAttributePoint, xpForNextLevel } from "../engine/game.js";

export class WindowManager {
  constructor({ catalogs, onCommand, onRefresh }) {
    this.catalogs = catalogs;
    this.onCommand = onCommand;
    this.onRefresh = onRefresh;
    this.backdrop = document.getElementById("modal-backdrop");
    this.titleEl = document.getElementById("modal-title");
    this.bodyEl = document.getElementById("modal-body");

    document.getElementById("modal-close").addEventListener("click", () => this.close());
    this.backdrop.addEventListener("click", (e) => {
      if (e.target === this.backdrop) this.close();
    });
  }

  isOpen() {
    return !this.backdrop.hidden;
  }

  close() {
    this.backdrop.hidden = true;
    this.bodyEl.innerHTML = "";
  }

  #open(title, htmlOrNode) {
    this.titleEl.textContent = title;
    this.bodyEl.innerHTML = "";
    if (typeof htmlOrNode === "string") {
      this.bodyEl.innerHTML = htmlOrNode;
    } else {
      this.bodyEl.appendChild(htmlOrNode);
    }
    this.backdrop.hidden = false;
  }

  showStats(player) {
    const neededXp = xpForNextLevel(player.level);
    const pct = Math.min(100, Math.round(((player.xp || 0) / neededXp) * 100));
    const pts = player.attributePoints || 0;

    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <p><strong>Level:</strong> ${player.level} &nbsp;|&nbsp; <strong>XP:</strong> ${player.xp}/${neededXp} &nbsp;|&nbsp; <strong>AC:</strong> ${player.ac}</p>
      <div class="xp-bar xp-bar-lg"><div class="xp-bar-fill" style="width:${pct}%"></div></div>
      <p><strong>HP:</strong> ${player.hp}/${player.maxHp} &nbsp;|&nbsp; <strong>Stamina:</strong> ${player.stamina}/${player.maxStamina}${player.maxMana ? ` &nbsp;|&nbsp; <strong>Mana:</strong> ${player.mana}/${player.maxMana}` : ""}</p>
      <h4>Attributes ${pts > 0 ? `<span class="badge">Points available: ${pts}</span>` : ""}</h4>
    `;

    const grid = document.createElement("div");
    grid.className = "creator-grid";
    for (const [k, v] of Object.entries(player.attributes)) {
      const m = attrModifier(v);
      const row = document.createElement("div");
      row.className = "stat-attr-row";
      row.innerHTML = `<span><strong>${k}:</strong> ${v} (${m >= 0 ? `+${m}` : m})</span>`;
      if (pts > 0) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-sm";
        btn.textContent = "+1";
        btn.title = `Increase ${k} by 1`;
        btn.addEventListener("click", () => {
          if (spendAttributePoint(player, k, this.catalogs.items)) {
            this.onRefresh();
            this.showStats(player);
          }
        });
        row.appendChild(btn);
      }
      grid.appendChild(row);
    }
    wrap.appendChild(grid);

    const skills = player.skills.length ? player.skills.join(", ") : "None";
    const spells = player.spells.length
      ? player.spells.map((s) => `<li><strong>${s.name}</strong> (${s.manaCost} MP) — ${s.description}</li>`).join("")
      : "<li>None</li>";

    const extra = document.createElement("div");
    extra.innerHTML = `
      <h4>Proficient Skills</h4>
      <p>${skills}</p>
      <h4>Spells</h4>
      <ul>${spells}</ul>
    `;
    wrap.appendChild(extra);

    this.#open(`${player.name} — ${player.raceName} ${player.className}`, wrap);
  }

  showInventory(player) {
    const wrap = document.createElement("div");
    const main = this.catalogs.items.find((i) => i.id === player.equipment.mainHand)?.name || "Empty";
    const off = this.catalogs.items.find((i) => i.id === player.equipment.offHand)?.name || "Empty";

    wrap.innerHTML = `
      <p><strong>Main Hand:</strong> ${main} &nbsp;|&nbsp; <strong>Off Hand:</strong> ${off}</p>
      <h4>Backpack</h4>
    `;

    if (!player.inventory.length) {
      wrap.innerHTML += "<p class='hint'>Your backpack is empty.</p>";
    } else {
      const list = document.createElement("div");
      list.className = "dialog-choices";
      const seenEquipped = new Set();
      for (const itemId of player.inventory) {
        const def = this.catalogs.items.find((i) => i.id === itemId);
        const isEquipped =
          Boolean(def?.slot) &&
          player.equipment[def.slot] === itemId &&
          !seenEquipped.has(def.slot);
        if (isEquipped) seenEquipped.add(def.slot);

        const row = document.createElement("div");
        row.className = "skill-item";
        row.innerHTML = `<div style="flex:1"><strong>${def?.name || itemId}</strong>${isEquipped ? ' <span class="badge">Equipped</span>' : ""}<div class="hint">${def?.description || ""}</div></div>`;
        if (def?.slot) {
          const btn = document.createElement("button");
          btn.className = "btn btn-sm";
          btn.textContent = isEquipped ? "Unequip" : "Equip";
          btn.addEventListener("click", () => {
            this.onCommand(`${isEquipped ? "unequip" : "equip"} ${def.name}`);
            this.showInventory(player);
          });
          row.appendChild(btn);
        } else if (def?.category === "consumable") {
          const btn = document.createElement("button");
          btn.className = "btn btn-sm";
          btn.textContent = "Use";
          btn.addEventListener("click", () => {
            this.onCommand(`use ${def.name}`);
            this.showInventory(player);
          });
          row.appendChild(btn);
        }
        const dropBtn = document.createElement("button");
        dropBtn.className = "btn btn-sm";
        dropBtn.textContent = "Drop";
        dropBtn.addEventListener("click", () => {
          this.onCommand(`drop ${def?.name || itemId}`);
          this.showInventory(player);
        });
        row.appendChild(dropBtn);
        list.appendChild(row);
      }
      wrap.appendChild(list);
    }
    this.#open("Equipment & Inventory", wrap);
  }

  showHelp() {
    const rows = this.catalogs.commands
      .map((c) => `<li><code>${c.usage}</code> — ${c.description}</li>`)
      .join("");
    this.#open("Supported Commands", `<ul>${rows}</ul>`);
  }

  showPauseMenu({ onSave, onOptions, onQuit }) {
    const wrap = document.createElement("div");
    wrap.className = "menu-actions";
    const items = [
      { label: "Resume Game (Esc)", cls: "btn btn-primary", fn: () => this.close() },
      { label: "Save Game", cls: "btn", fn: () => { onSave(); this.close(); } },
      { label: "Options", cls: "btn", fn: () => { this.close(); onOptions(); } },
      { label: "Quit to Main Menu", cls: "btn", fn: () => { this.close(); onQuit(); } },
    ];
    for (const item of items) {
      const btn = document.createElement("button");
      btn.className = item.cls;
      btn.textContent = item.label;
      btn.addEventListener("click", item.fn);
      wrap.appendChild(btn);
    }
    this.#open("Game Menu", wrap);
  }

  showSlainModal({ onQuit }) {
    const wrap = document.createElement("div");
    const msg = document.createElement("p");
    msg.className = "log-danger";
    msg.textContent = "You have been slain! Return to the main menu to begin a new adventure.";
    wrap.appendChild(msg);

    const actions = document.createElement("div");
    actions.className = "menu-actions";
    actions.style.marginTop = "1rem";
    const btn = document.createElement("button");
    btn.className = "btn btn-primary";
    btn.textContent = "Quit to Main Menu";
    btn.addEventListener("click", () => {
      this.close();
      onQuit();
    });
    actions.appendChild(btn);
    wrap.appendChild(actions);

    this.#open("You Have Been Slain", wrap);
  }
}
