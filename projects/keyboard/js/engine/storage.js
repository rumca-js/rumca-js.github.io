const STORAGE_KEY = "skykeys_save_v1";

const DEFAULT_SETTINGS = {
  difficulty: "medium",
  speedMultiplier: 1.0,
  soundEnabled: true,
  caseSensitive: false,
};

export const DIFFICULTY_PRESETS = {
  easy: { lives: 7, speedScale: 0.75, spawnScale: 1.25 },
  medium: { lives: 5, speedScale: 1.0, spawnScale: 1.0 },
  hard: { lives: 3, speedScale: 1.35, spawnScale: 0.8 },
};

/**
 * Load persisted settings and per-level stats from localStorage.
 * @returns {{ settings: object, stats: Record<number, { completed: boolean, bestScore: number, bestAccuracy: number }> }}
 */
export function loadSaveData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { settings: { ...DEFAULT_SETTINGS }, stats: {} };
    }
    const parsed = JSON.parse(raw);
    return {
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      stats: parsed.stats || {},
    };
  } catch {
    return { settings: { ...DEFAULT_SETTINGS }, stats: {} };
  }
}

/**
 * Save settings to localStorage.
 * @param {object} settings
 */
export function saveSettings(settings) {
  const data = loadSaveData();
  data.settings = { ...DEFAULT_SETTINGS, ...settings };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

/**
 * Record level completion/best stats in localStorage.
 * @param {number} levelId
 * @param {{ completed: boolean, score: number, accuracy: number }} result
 */
export function saveLevelStats(levelId, { completed, score, accuracy }) {
  const data = loadSaveData();
  const prev = data.stats[levelId] || { completed: false, bestScore: 0, bestAccuracy: 0 };
  data.stats[levelId] = {
    completed: prev.completed || completed,
    bestScore: Math.max(prev.bestScore, score),
    bestAccuracy: Math.max(prev.bestAccuracy, accuracy),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}
