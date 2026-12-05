import { LEVELS } from "./levels/levels.js";
import { loadSaveData, saveSettings, saveLevelStats } from "./engine/storage.js";
import { AudioEngine } from "./engine/audio.js";
import { ParticleSystem } from "./engine/particles.js";
import { BackgroundRenderer } from "./engine/background.js";
import { InputHandler } from "./engine/input.js";
import { Game } from "./engine/game.js";

const els = {
  canvas: document.getElementById("game-canvas"),
  hud: document.getElementById("hud"),
  hudLevel: document.getElementById("hud-level"),
  hudProgress: document.getElementById("hud-progress"),
  hudRemaining: document.getElementById("hud-remaining"),
  hudAccuracy: document.getElementById("hud-accuracy"),
  hudScore: document.getElementById("hud-score"),
  hudCombo: document.getElementById("hud-combo"),
  hudLives: document.getElementById("hud-lives"),
  screenStart: document.getElementById("screen-start"),
  screenOptions: document.getElementById("screen-options"),
  screenPause: document.getElementById("screen-pause"),
  screenResult: document.getElementById("screen-result"),
  levelGrid: document.getElementById("level-grid"),
  btnStart: document.getElementById("btn-start-game"),
  btnOpenOptions: document.getElementById("btn-open-options"),
  btnCloseOptions: document.getElementById("btn-close-options"),
  btnPause: document.getElementById("btn-pause"),
  btnResume: document.getElementById("btn-resume"),
  btnRestartPause: document.getElementById("btn-restart-pause"),
  btnQuitPause: document.getElementById("btn-quit-pause"),
  btnNextLevel: document.getElementById("btn-next-level"),
  btnRetryLevel: document.getElementById("btn-retry-level"),
  btnResultMenu: document.getElementById("btn-result-menu"),
  optDifficulty: document.getElementById("opt-difficulty"),
  optSpeed: document.getElementById("opt-speed"),
  optSpeedVal: document.getElementById("opt-speed-val"),
  optSound: document.getElementById("opt-sound"),
  optCase: document.getElementById("opt-case"),
  resultTitle: document.getElementById("result-title"),
  resultSubtitle: document.getElementById("result-subtitle"),
  resScore: document.getElementById("res-score"),
  resAccuracy: document.getElementById("res-accuracy"),
  resDestroyed: document.getElementById("res-destroyed"),
  resCombo: document.getElementById("res-combo"),
};

let saveData = loadSaveData();
let selectedLevelId = LEVELS[0].id;

const audio = new AudioEngine();
const particles = new ParticleSystem();
const background = new BackgroundRenderer();

let game;

const input = new InputHandler({
  onHit: (target) => game.handleHit(target),
  onDestroy: (target) => game.handleDestroy(target),
  onMiss: () => game.handleMiss(),
  onPauseToggle: () => togglePause(),
});

game = new Game({
  canvas: els.canvas,
  audio,
  particles,
  background,
  input,
  onHudUpdate: updateHud,
  onLevelEnd: handleLevelEnd,
});

function showOnlyScreen(screen) {
  [els.screenStart, els.screenOptions, els.screenPause, els.screenResult].forEach((el) => {
    el.classList.toggle("hidden", el !== screen);
  });
}

function renderLevelCards() {
  saveData = loadSaveData();
  els.levelGrid.innerHTML = "";

  for (const level of LEVELS) {
    const stat = saveData.stats[level.id];
    const card = document.createElement("button");
    card.type = "button";
    card.className = `level-card${level.id === selectedLevelId ? " selected" : ""}`;
    card.innerHTML = `
      <div class="level-card-header">
        <span>${level.id}. ${level.name}</span>
        ${stat?.completed ? '<span class="level-badge">Cleared</span>' : ""}
      </div>
      <div class="level-desc">${level.description}</div>
      <div class="level-meta">${
        stat ? `Best: ${stat.bestScore} · ${stat.bestAccuracy}%` : `Targets: ${level.targetCount}`
      }</div>
    `;
    card.addEventListener("click", () => {
      selectedLevelId = level.id;
      renderLevelCards();
    });
    els.levelGrid.appendChild(card);
  }
}

function syncOptionsUI() {
  const { settings } = saveData;
  els.optDifficulty.value = settings.difficulty;
  els.optSpeed.value = String(settings.speedMultiplier);
  els.optSpeedVal.textContent = `${Number(settings.speedMultiplier).toFixed(1)}x`;
  els.optSound.checked = settings.soundEnabled;
  els.optCase.checked = settings.caseSensitive;
}

function startSelectedLevel() {
  const level = LEVELS.find((l) => l.id === selectedLevelId) || LEVELS[0];
  saveData = loadSaveData();
  showOnlyScreen(null);
  els.hud.classList.remove("hidden");
  game.startLevel(level, saveData.settings);
}

function updateHud(hud) {
  els.hudLevel.textContent = String(hud.levelId);
  els.hudProgress.textContent = `${hud.destroyed} / ${hud.targetCount}`;
  els.hudRemaining.textContent = String(hud.remaining);
  els.hudAccuracy.textContent = `${hud.accuracy}%`;
  els.hudScore.textContent = String(hud.score);
  els.hudCombo.textContent = `${hud.combo}x`;
  els.hudLives.textContent = "♥".repeat(Math.max(0, hud.lives));
}

function togglePause() {
  if (game.state === "playing") {
    game.pause();
    showOnlyScreen(els.screenPause);
  } else if (game.state === "paused") {
    showOnlyScreen(null);
    game.resume();
  }
}

function handleLevelEnd(result) {
  saveLevelStats(result.levelId, {
    completed: result.won,
    score: result.score,
    accuracy: result.accuracy,
  });

  els.resultTitle.textContent = result.won ? "Level Complete!" : "Game Over";
  els.resultSubtitle.textContent = result.won
    ? "Great typing! Ready for the next sky?"
    : "Too many targets hit the ground. Try again!";
  els.resScore.textContent = String(result.score);
  els.resAccuracy.textContent = `${result.accuracy}%`;
  els.resDestroyed.textContent = String(result.destroyed);
  els.resCombo.textContent = `${result.maxCombo}x`;

  const hasNext = LEVELS.some((l) => l.id === result.levelId + 1);
  els.btnNextLevel.classList.toggle("hidden", !result.won || !hasNext);
  showOnlyScreen(els.screenResult);
}

function goToMainMenu() {
  game.stop();
  els.hud.classList.add("hidden");
  renderLevelCards();
  showOnlyScreen(els.screenStart);
}

// Event Wiring
window.addEventListener("resize", () => game.resize());

els.btnStart.addEventListener("click", startSelectedLevel);
els.btnOpenOptions.addEventListener("click", () => {
  syncOptionsUI();
  showOnlyScreen(els.screenOptions);
});

els.optSpeed.addEventListener("input", () => {
  els.optSpeedVal.textContent = `${Number(els.optSpeed.value).toFixed(1)}x`;
});

els.btnCloseOptions.addEventListener("click", () => {
  const newSettings = {
    difficulty: els.optDifficulty.value,
    speedMultiplier: Number(els.optSpeed.value),
    soundEnabled: els.optSound.checked,
    caseSensitive: els.optCase.checked,
  };
  saveSettings(newSettings);
  saveData = loadSaveData();
  showOnlyScreen(els.screenStart);
});

els.btnPause.addEventListener("click", togglePause);
els.btnResume.addEventListener("click", togglePause);
els.btnRestartPause.addEventListener("click", startSelectedLevel);
els.btnQuitPause.addEventListener("click", goToMainMenu);

els.btnNextLevel.addEventListener("click", () => {
  selectedLevelId += 1;
  startSelectedLevel();
});
els.btnRetryLevel.addEventListener("click", startSelectedLevel);
els.btnResultMenu.addEventListener("click", goToMainMenu);

// Initial Render
syncOptionsUI();
renderLevelCards();
showOnlyScreen(els.screenStart);
