/**
 * Explicit typed-command parser for the MUD.
 */

const MOVE_ALIASES = {
  n: { dx: 0, dy: -1, dir: "north" },
  north: { dx: 0, dy: -1, dir: "north" },
  s: { dx: 0, dy: 1, dir: "south" },
  south: { dx: 0, dy: 1, dir: "south" },
  w: { dx: -1, dy: 0, dir: "west" },
  west: { dx: -1, dy: 0, dir: "west" },
  e: { dx: 1, dy: 0, dir: "east" },
  east: { dx: 1, dy: 0, dir: "east" },
};

export function parseCommand(rawInput) {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) return { type: "empty", raw: "" };

  const parts = trimmed.split(/\s+/);
  const verb = parts[0].toLowerCase();
  const rest = parts.slice(1).join(" ");

  if (MOVE_ALIASES[verb]) {
    return { type: "move", ...MOVE_ALIASES[verb], raw: trimmed };
  }

  switch (verb) {
    case "l":
    case "look":
      return { type: "look", target: rest, raw: trimmed };
    case "examine":
    case "inspect":
    case "x":
      return { type: "examine", target: rest, raw: trimmed };
    case "open":
      return { type: "open", target: rest, raw: trimmed };
    case "close":
      return { type: "close", target: rest, raw: trimmed };
    case "sit":
      return { type: "sit", target: rest, raw: trimmed };
    case "stand":
    case "up":
      return { type: "stand", raw: trimmed };
    case "chop":
      return { type: "chop", target: rest, raw: trimmed };
    case "harvest":
      return { type: "harvest", target: rest, raw: trimmed };
    case "enter":
    case "travel":
      return { type: "enter", target: rest, raw: trimmed };
    case "take":
    case "get":
    case "pickup":
      return { type: "take", target: rest, raw: trimmed };
    case "drop":
      return { type: "drop", target: rest, raw: trimmed };
    case "equip":
    case "wield":
      return { type: "equip", target: rest, raw: trimmed };
    case "unequip":
    case "remove":
      return { type: "unequip", target: rest, raw: trimmed };
    case "use":
    case "drink":
      return { type: "use", target: rest, raw: trimmed };
    case "talk":
    case "speak":
      return { type: "talk", target: rest, raw: trimmed };
    case "attack":
    case "hit":
    case "fight":
    case "kill":
      return { type: "attack", target: rest, raw: trimmed };
    case "cast": {
      const spell = parts[1]?.toLowerCase() || "";
      const target = parts.slice(2).join(" ");
      return { type: "cast", spell, target, raw: trimmed };
    }
    case "shout":
    case "yell":
      return { type: "shout", message: rest, raw: trimmed };
    case "whisper": {
      const target = parts[1] || "";
      const message = parts.slice(2).join(" ");
      return { type: "whisper", target, message, raw: trimmed };
    }
    case "help":
    case "commands":
    case "?":
      return { type: "help", raw: trimmed };
    case "stats":
      return { type: "stats", raw: trimmed };
    case "inventory":
    case "inv":
    case "i":
      return { type: "inventory", raw: trimmed };
    case "save":
      return { type: "save", raw: trimmed };
    case "clear":
      return { type: "clear", raw: trimmed };
    case "quit":
    case "exit":
      return { type: "quit", raw: trimmed };
    default:
      return { type: "unknown", verb, rest, raw: trimmed };
  }
}

export class CommandHistory {
  constructor(maxSize = 30) {
    this.maxSize = maxSize;
    this.entries = [];
    this.index = -1;
    this.draft = "";
  }

  push(raw) {
    const cmd = String(raw || "").trim();
    if (!cmd) return;
    if (this.entries[this.entries.length - 1] !== cmd) {
      this.entries.push(cmd);
      if (this.entries.length > this.maxSize) {
        this.entries.shift();
      }
    }
    this.resetCursor();
  }

  resetCursor() {
    this.index = -1;
    this.draft = "";
  }

  previous(currentInput = "") {
    if (!this.entries.length) return null;
    if (this.index === -1) {
      this.draft = currentInput;
      this.index = this.entries.length - 1;
    } else if (this.index > 0) {
      this.index -= 1;
    }
    return this.entries[this.index];
  }

  next() {
    if (this.index === -1) return null;
    if (this.index < this.entries.length - 1) {
      this.index += 1;
      return this.entries[this.index];
    }
    this.index = -1;
    const restored = this.draft;
    this.draft = "";
    return restored;
  }
}
