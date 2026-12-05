/**
 * localStorage persistence for options and optional game saves.
 */

const OPTIONS_KEY = "mud_options_v1";
const SAVE_KEY = "mud_save_v1";

export const DEFAULT_OPTIONS = {
  theme: "dark-fantasy",
  renderer: "ascii",
  audioEnabled: true,
  mobileControls: false,
};

export function loadOptions() {
  try {
    const raw = localStorage.getItem(OPTIONS_KEY);
    return raw ? { ...DEFAULT_OPTIONS, ...JSON.parse(raw) } : { ...DEFAULT_OPTIONS };
  } catch {
    return { ...DEFAULT_OPTIONS };
  }
}

export function saveOptions(opts) {
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(opts));
  } catch {
    // Ignore storage errors
  }
}

export function hasSavedGame() {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function saveGameState(player, world) {
  try {
    const skulls = [];
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        if (world.getCell(x, y)?.skull) skulls.push({ x, y });
      }
    }
    const payload = {
      player,
      worldId: world.id,
      skulls,
      npcs: world.npcs.map((n) => ({
        instanceId: n.instanceId,
        x: n.x,
        y: n.y,
        hp: n.hp,
        alive: n.alive,
        aggressiveness: n.aggressiveness,
      })),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadGameState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
