/**
 * Closable modal windows for Stats, Inventory/Equipment, Commands Help, and NPC Dialogs (with graph viewer).
 */
import { attrModifier } from "../engine/combat.js";
import { DialogRunner } from "../engine/dialog.js";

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
    const attrs = Object.entries(player.attributes)
      .map(([k, v]) => {
        const m = attrModifier(v);
        return `<div><strong>${k}:</strong> ${v} (${m >= 0 ? `+${m}` : m})</div>`;
      })
      .join("");
    const skills = player.skills.length ? player.skills.join(", ") : "None";
    const spells = player.spells.length
      ? player.spells.map((s) => `<li><strong>${s.name}</strong> (${s.manaCost} MP) — ${s.description}</li>`).join("")
      : "<li>None</li>";

    this.#open(
      `${player.name} — ${player.raceName} ${player.className}`,
      `
      <p><strong>Level:</strong> ${player.level} &nbsp;|&nbsp; <strong>XP:</strong> ${player.xp} &nbsp;|&nbsp; <strong>AC:</strong> ${player.ac}</p>
      <p><strong>HP:</strong> ${player.hp}/${player.maxHp} &nbsp;|&nbsp; <strong>Stamina:</strong> ${player.stamina}/${player.maxStamina}${player.maxMana ? ` &nbsp;|&nbsp; <strong>Mana:</strong> ${player.mana}/${player.maxMana}` : ""}</p>
      <h4>Attributes</h4>
      <div class="creator-grid">${attrs}</div>
      <h4>Proficient Skills</h4>
      <p>${skills}</p>
      <h4>Spells</h4>
      <ul>${spells}</ul>
      `
    );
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

  showDialog(dialogData, player, logView) {
    const runner = new DialogRunner(
      dialogData,
      player,
      this.catalogs.skills,
      this.catalogs.items
    );

    const renderNode = () => {
      const node = runner.getCurrentNode();
      if (!node) {
        this.close();
        this.onRefresh();
        return;
      }
      const wrap = document.createElement("div");
      const p = document.createElement("p");
      p.textContent = node.text;
      wrap.appendChild(p);

      const choicesDiv = document.createElement("div");
      choicesDiv.className = "dialog-choices";
      const visible = (node.choices || []).filter((c) => runner.isChoiceVisible(c));

      visible.forEach((choice, idx) => {
        const btn = document.createElement("button");
        btn.className = "btn";
        btn.textContent = choice.label;
        btn.addEventListener("click", () => {
          const res = runner.choose(idx);
          for (const msg of res.logs) {
            logView.append(msg, "info");
          }
          if (res.ended) {
            this.close();
            this.onRefresh();
          } else {
            renderNode();
          }
        });
        choicesDiv.appendChild(btn);
      });
      wrap.appendChild(choicesDiv);

      const graphBtn = document.createElement("button");
      graphBtn.className = "btn btn-sm";
      graphBtn.style.marginTop = "0.75rem";
      graphBtn.textContent = "View Dialog Diagram";
      const graphPre = document.createElement("pre");
      graphPre.className = "dialog-graph";
      graphPre.hidden = true;
      graphPre.textContent = Object.entries(dialogData.nodes)
        .map(([id, n]) => {
          const edges = (n.choices || [])
            .map((c) => `  --[${c.label}]--> ${c.next || "END"}`)
            .join("\n");
          return `[${id}]\n${edges}`;
        })
        .join("\n\n");

      graphBtn.addEventListener("click", () => {
        graphPre.hidden = !graphPre.hidden;
      });
      wrap.appendChild(graphBtn);
      wrap.appendChild(graphPre);

      this.#open(dialogData.npcName || "Conversation", wrap);
    };

    renderNode();
  }
}
