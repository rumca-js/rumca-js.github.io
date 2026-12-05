/**
 * Inline NPC conversation panel rendered between the cell banner and command input.
 * Supports numbered command responses (1, 2, 3...) and clickable choice buttons without
 * polluting command history.
 */
import { DialogRunner } from "../engine/dialog.js";

export class InlineDialogView {
  constructor(containerEl, catalogs, { onRefresh, onLog, onFocusInput } = {}) {
    this.containerEl = containerEl;
    this.catalogs = catalogs;
    this.onRefresh = onRefresh || (() => {});
    this.onLog = onLog || (() => {});
    this.onFocusInput = onFocusInput || (() => {});
    this.runner = null;
    this.hintText = "";
    this.showDiagram = false;
  }

  isActive() {
    return Boolean(this.runner);
  }

  open(dialogData, player) {
    this.runner = new DialogRunner(
      dialogData,
      player,
      this.catalogs.skills,
      this.catalogs.items
    );
    this.hintText = "";
    this.showDiagram = false;
    this.#render();
    this.onFocusInput();
  }

  close() {
    if (!this.runner) return;
    this.runner = null;
    this.hintText = "";
    this.showDiagram = false;
    this.containerEl.innerHTML = "";
    this.containerEl.hidden = true;
    this.onRefresh();
  }

  getVisibleChoices() {
    const node = this.runner?.getCurrentNode();
    if (!node) return [];
    return (node.choices || []).filter((c) => this.runner.isChoiceVisible(c));
  }

  selectChoice(index) {
    if (!this.runner) return false;
    const res = this.runner.choose(index);
    for (const msg of res.logs) {
      this.onLog(msg, "info");
    }
    this.hintText = "";
    if (res.ended) {
      this.close();
    } else {
      this.#render();
      this.onRefresh();
      this.onFocusInput();
    }
    return true;
  }

  handleInput(raw) {
    if (!this.runner) return false;
    const trimmed = String(raw || "").trim();
    const visible = this.getVisibleChoices();

    if (/^\d+$/.test(trimmed)) {
      const idx = Number(trimmed) - 1;
      if (idx >= 0 && idx < visible.length) {
        return this.selectChoice(idx);
      }
      this.hintText = visible.length
        ? `Invalid choice. Enter 1–${visible.length}, or press Escape to leave.`
        : "Press Escape to leave.";
      this.#render();
      return true;
    }

    if (/^(leave|bye|exit|quit)$/i.test(trimmed)) {
      this.close();
      return true;
    }

    this.hintText = visible.length
      ? `Enter 1–${visible.length} to respond, or press Escape to leave.`
      : "Press Escape to leave.";
    this.#render();
    return true;
  }

  #render() {
    const node = this.runner?.getCurrentNode();
    if (!node) {
      this.close();
      return;
    }

    const dialogData = this.runner.data;
    const visible = this.getVisibleChoices();

    this.containerEl.innerHTML = "";

    const header = document.createElement("div");
    header.className = "inline-dialog-header";

    const title = document.createElement("strong");
    title.textContent = dialogData.npcName || "Conversation";
    header.appendChild(title);

    const actions = document.createElement("div");
    actions.className = "inline-dialog-actions";

    const graphBtn = document.createElement("button");
    graphBtn.type = "button";
    graphBtn.className = "btn btn-sm";
    graphBtn.textContent = "Diagram";
    graphBtn.addEventListener("click", () => {
      this.showDiagram = !this.showDiagram;
      this.#render();
    });
    actions.appendChild(graphBtn);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "btn btn-sm";
    closeBtn.textContent = "Leave (Esc)";
    closeBtn.addEventListener("click", () => {
      this.close();
      this.onFocusInput();
    });
    actions.appendChild(closeBtn);

    header.appendChild(actions);
    this.containerEl.appendChild(header);

    const textEl = document.createElement("p");
    textEl.className = "inline-dialog-text";
    textEl.textContent = node.text;
    this.containerEl.appendChild(textEl);

    if (visible.length) {
      const choicesDiv = document.createElement("div");
      choicesDiv.className = "dialog-choices";
      visible.forEach((choice, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn";
        btn.textContent = `${idx + 1}. ${choice.label}`;
        btn.addEventListener("click", () => this.selectChoice(idx));
        choicesDiv.appendChild(btn);
      });
      this.containerEl.appendChild(choicesDiv);
    }

    if (this.hintText) {
      const hint = document.createElement("div");
      hint.className = "inline-dialog-hint";
      hint.textContent = this.hintText;
      this.containerEl.appendChild(hint);
    }

    if (this.showDiagram) {
      const graphPre = document.createElement("pre");
      graphPre.className = "dialog-graph";
      graphPre.textContent = Object.entries(dialogData.nodes)
        .map(([id, n]) => {
          const edges = (n.choices || [])
            .map((c) => `  --[${c.label}]--> ${c.next || "END"}`)
            .join("\n");
          return `[${id}]\n${edges}`;
        })
        .join("\n\n");
      this.containerEl.appendChild(graphPre);
    }

    this.containerEl.hidden = false;
  }
}
