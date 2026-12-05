/**
 * Character Creator UI: Race, Class (incl. Mage), Attributes (point-buy or 4d6 roll), and Skills.
 */
import { attrModifier } from "../engine/combat.js";
import { createPlayer } from "../engine/game.js";

const ATTRS = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];
const MAX_SKILLS = 2;

export class CharacterCreator {
  constructor({ races, classes, skills, items, onComplete, onBack }) {
    this.races = races;
    this.classes = classes;
    this.skills = skills;
    this.items = items;
    this.onComplete = onComplete;
    this.onBack = onBack;

    this.pointsLeft = 6;
    this.attributes = { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 };
    this.selectedSkills = new Set(["athletics", "perception"]);

    this.elName = document.getElementById("hero-name");
    this.elRace = document.getElementById("hero-race");
    this.elClass = document.getElementById("hero-class");
    this.elRaceDesc = document.getElementById("race-desc");
    this.elClassDesc = document.getElementById("class-desc");
    this.elPoints = document.getElementById("attr-points");
    this.elAttrs = document.getElementById("attr-controls");
    this.elSkills = document.getElementById("skill-list");
    this.elSkillLimit = document.getElementById("skill-limit");

    this.#init();
  }

  #init() {
    this.elRace.innerHTML = this.races
      .map((r) => `<option value="${r.id}">${r.name}</option>`)
      .join("");
    this.elClass.innerHTML = this.classes
      .map((c) => `<option value="${c.id}">${c.name}</option>`)
      .join("");

    this.elRace.addEventListener("change", () => this.#updateDescriptions());
    this.elClass.addEventListener("change", () => {
      const cls = this.classes.find((c) => c.id === this.elClass.value);
      if (cls?.recommendedSkills) {
        this.selectedSkills = new Set(cls.recommendedSkills.slice(0, MAX_SKILLS));
        this.#renderSkills();
      }
      this.#updateDescriptions();
    });

    document.getElementById("btn-roll-attrs").addEventListener("click", () => this.#roll4d6());
    document.getElementById("btn-creator-back").addEventListener("click", () => this.onBack());
    document.getElementById("btn-enter-world").addEventListener("click", () => this.#submit());

    this.#updateDescriptions();
    this.#renderAttrs();
    this.#renderSkills();
  }

  #updateDescriptions() {
    const race = this.races.find((r) => r.id === this.elRace.value);
    const cls = this.classes.find((c) => c.id === this.elClass.value);
    this.elRaceDesc.textContent = race?.description || "";
    this.elClassDesc.textContent = cls?.description || "";
    this.#renderAttrs();
  }

  #roll4d6() {
    this.pointsLeft = 0;
    for (const attr of ATTRS) {
      const rolls = Array.from({ length: 4 }, () => Math.floor(Math.random() * 6) + 1);
      rolls.sort((a, b) => a - b);
      this.attributes[attr] = rolls[1] + rolls[2] + rolls[3];
    }
    this.#renderAttrs();
  }

  #renderAttrs() {
    const race = this.races.find((r) => r.id === this.elRace.value);
    this.elPoints.textContent = `Points left: ${this.pointsLeft}`;
    this.elAttrs.innerHTML = "";

    for (const attr of ATTRS) {
      const bonus = race?.bonuses?.[attr] || 0;
      const total = this.attributes[attr] + bonus;
      const mod = attrModifier(total);
      const box = document.createElement("div");
      box.className = "attr-box";
      box.innerHTML = `
        <strong>${attr}</strong>
        <div>${total} (${mod >= 0 ? `+${mod}` : mod})</div>
        <div class="hint">${bonus ? `Race ${bonus > 0 ? `+${bonus}` : bonus}` : "&nbsp;"}</div>
        <div class="attr-controls-row">
          <button type="button" class="btn btn-sm" data-dec="${attr}">-</button>
          <button type="button" class="btn btn-sm" data-inc="${attr}">+</button>
        </div>
      `;
      box.querySelector(`[data-dec="${attr}"]`).addEventListener("click", () => {
        if (this.attributes[attr] > 8) {
          this.attributes[attr] -= 1;
          this.pointsLeft += 1;
          this.#renderAttrs();
        }
      });
      box.querySelector(`[data-inc="${attr}"]`).addEventListener("click", () => {
        if (this.pointsLeft > 0 && this.attributes[attr] < 18) {
          this.attributes[attr] += 1;
          this.pointsLeft -= 1;
          this.#renderAttrs();
        }
      });
      this.elAttrs.appendChild(box);
    }
  }

  #renderSkills() {
    this.elSkillLimit.textContent = `Picked ${this.selectedSkills.size}/${MAX_SKILLS}`;
    this.elSkills.innerHTML = "";

    for (const sk of this.skills) {
      const label = document.createElement("label");
      label.className = "skill-item";
      const checked = this.selectedSkills.has(sk.id);
      label.innerHTML = `
        <input type="checkbox" ${checked ? "checked" : ""} />
        <div>
          <strong>${sk.name}</strong> (${sk.attr})
          <div class="hint">${sk.description}</div>
        </div>
      `;
      const cb = label.querySelector("input");
      cb.addEventListener("change", () => {
        if (cb.checked) {
          if (this.selectedSkills.size >= MAX_SKILLS) {
            cb.checked = false;
            return;
          }
          this.selectedSkills.add(sk.id);
        } else {
          this.selectedSkills.delete(sk.id);
        }
        this.elSkillLimit.textContent = `Picked ${this.selectedSkills.size}/${MAX_SKILLS}`;
      });
      this.elSkills.appendChild(label);
    }
  }

  #submit() {
    const race = this.races.find((r) => r.id === this.elRace.value);
    const cls = this.classes.find((c) => c.id === this.elClass.value);
    const player = createPlayer({
      name: this.elName.value.trim() || "Adventurer",
      race,
      cls,
      attributes: this.attributes,
      skills: [...this.selectedSkills],
      itemsCatalog: this.items,
    });
    this.onComplete(player);
  }
}
