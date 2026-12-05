/**
 * Narrative log & cell description banner above user input.
 * Safely renders [[kind:text]] highlight tokens without raw innerHTML.
 */

const TOKEN_RE = /\[\[(object|character|hostile|item|location):([^\]]+)\]\]/g;

function renderRichText(target, text) {
  target.textContent = "";
  const str = String(text || "");
  let lastIndex = 0;

  for (const match of str.matchAll(TOKEN_RE)) {
    if (match.index > lastIndex) {
      target.appendChild(document.createTextNode(str.slice(lastIndex, match.index)));
    }
    const span = document.createElement("span");
    span.className = `hl hl-${match[1]}`;
    span.textContent = match[2];
    target.appendChild(span);
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < str.length) {
    target.appendChild(document.createTextNode(str.slice(lastIndex)));
  }
}

export class LogView {
  constructor(logEl, bannerEl, lastOutputEl = null) {
    this.logEl = logEl;
    this.bannerEl = bannerEl;
    this.lastOutputEl = lastOutputEl;
  }

  setBanner(text) {
    renderRichText(this.bannerEl, text);
  }

  setLastOutput(commandText, entries = []) {
    if (!this.lastOutputEl) return;
    const filtered = entries.filter((e) => !e.isCellDescription);
    this.lastOutputEl.innerHTML = "";
    if (!filtered.length) {
      this.lastOutputEl.hidden = true;
      return;
    }
    const label = document.createElement("div");
    label.className = "last-output-label";
    label.textContent = `Last Command: > ${commandText}`;
    this.lastOutputEl.appendChild(label);

    for (const entry of filtered) {
      const div = document.createElement("div");
      div.className = `log-entry log-${entry.kind || "info"}`;
      renderRichText(div, entry.text);
      this.lastOutputEl.appendChild(div);
    }
    this.lastOutputEl.hidden = false;
  }

  append(text, kind = "info") {
    const div = document.createElement("div");
    div.className = `log-entry log-${kind}`;
    renderRichText(div, text);
    this.logEl.appendChild(div);
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  clear() {
    this.logEl.innerHTML = "";
    if (this.lastOutputEl) {
      this.lastOutputEl.innerHTML = "";
      this.lastOutputEl.hidden = true;
    }
  }
}
