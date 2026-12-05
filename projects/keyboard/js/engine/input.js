/**
 * Handles keyboard input, target matching, and word-lock rules.
 */
export class InputHandler {
  /**
   * @param {object} callbacks
   * @param {(target: import('./target.js').Target) => void} callbacks.onHit
   * @param {(target: import('./target.js').Target) => void} callbacks.onDestroy
   * @param {() => void} callbacks.onMiss
   * @param {() => void} callbacks.onPauseToggle
   */
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.active = false;
    this.caseSensitive = false;
    this.lockedTarget = null;
    this.getTargets = () => [];

    this._boundKeyDown = (event) => this.#onKeyDown(event);
    window.addEventListener("keydown", this._boundKeyDown);
  }

  setTargetsProvider(fn) {
    this.getTargets = fn;
  }

  setActive(active) {
    this.active = active;
    if (!active) {
      this.clearLock();
    }
  }

  setCaseSensitive(enabled) {
    this.caseSensitive = enabled;
  }

  clearLock() {
    if (this.lockedTarget) {
      this.lockedTarget.isLocked = false;
      this.lockedTarget = null;
    }
  }

  destroy() {
    window.removeEventListener("keydown", this._boundKeyDown);
  }

  #matches(expected, typed) {
    if (this.caseSensitive) {
      return expected === typed;
    }
    return expected.toLowerCase() === typed.toLowerCase();
  }

  #onKeyDown(event) {
    if (event.key === "Escape") {
      if (this.lockedTarget && this.active) {
        this.clearLock();
        return;
      }
      this.callbacks.onPauseToggle?.();
      return;
    }

    if (!this.active) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === "Backspace" && this.lockedTarget) {
      event.preventDefault();
      this.clearLock();
      return;
    }

    // Ignore non-character keys (Shift, Tab, Enter, Arrow keys, etc.)
    if (event.key.length !== 1) return;
    event.preventDefault();

    const typed = event.key;
    const targets = this.getTargets();

    // If locked onto a word, stay locked and check next character
    if (this.lockedTarget && targets.includes(this.lockedTarget)) {
      if (this.#matches(this.lockedTarget.nextChar, typed)) {
        this.#applyHit(this.lockedTarget);
      } else {
        this.callbacks.onMiss();
      }
      return;
    }

    this.lockedTarget = null;

    // Find lowest matching target on screen (largest y)
    let best = null;
    for (const target of targets) {
      if (this.#matches(target.nextChar, typed)) {
        if (!best || target.y > best.y) {
          best = target;
        }
      }
    }

    if (!best) {
      this.callbacks.onMiss();
      return;
    }

    if (best.text.length > 1) {
      best.isLocked = true;
      this.lockedTarget = best;
    }
    this.#applyHit(best);
  }

  #applyHit(target) {
    target.typedCount += 1;
    if (target.isComplete) {
      if (this.lockedTarget === target) {
        this.lockedTarget = null;
      }
      this.callbacks.onDestroy(target);
    } else {
      this.callbacks.onHit(target);
    }
  }
}
