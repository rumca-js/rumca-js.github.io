/**
 * Application bootstrap: loads JSON catalogs, wires screens, options, audio, and game loop.
 */
import { AudioEngine } from "./engine/audio.js";
import { GameEngine, xpForNextLevel } from "./engine/game.js";
import { CommandHistory } from "./engine/parser.js";
import {
  hasSavedGame,
  loadGameState,
  loadOptions,
  saveGameState,
  saveOptions,
} from "./engine/storage.js";
import { World } from "./engine/world.js";
import { renderMap } from "./renderers/renderer.js";
import { CharacterCreator } from "./ui/creator.js";
import { InlineDialogView } from "./ui/dialog-view.js";
import { LogView } from "./ui/narrative-view.js";
import { WindowManager } from "./ui/windows.js";

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}`);
  return res.json();
}

async function loadCatalogs() {
  const [config, races, classes, skills, commands, actions, weapons, tools, props, templates, npcs] =
    await Promise.all([
      fetchJson("data/config.json"),
      fetchJson("data/races.json"),
      fetchJson("data/classes.json"),
      fetchJson("data/skills.json"),
      fetchJson("data/commands.json"),
      fetchJson("data/actions.json"),
      fetchJson("data/items/weapons.json"),
      fetchJson("data/items/tools.json"),
      fetchJson("data/items/props.json"),
      fetchJson("data/characters/templates.json"),
      fetchJson("data/characters/npcs.json"),
    ]);

  return {
    config,
    races,
    classes,
    skills,
    commands,
    actions,
    items: [...weapons, ...tools],
    props,
    npcs: [...templates, ...npcs],
  };
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((el) => el.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function applyGlobalConfig(config) {
  const colors = config?.colors || {};
  const rootStyle = document.documentElement.style;
  for (const [key, val] of Object.entries(colors)) {
    rootStyle.setProperty(`--color-${key}`, val);
  }
}

function applyOptions(opts, audio) {
  document.documentElement.dataset.theme = opts.theme;
  document.getElementById("theme-stylesheet").href = `css/themes/${opts.theme}.css`;
  audio.setEnabled(opts.audioEnabled);
  document.getElementById("mobile-controls").hidden = !opts.mobileControls;
  const mapDisabled = opts.renderer === "none";
  document.getElementById("map-panel").hidden = mapDisabled;
  document.getElementById("map-container").hidden = mapDisabled;
  document.querySelector(".game-layout").classList.toggle("no-map", mapDisabled);
}

async function init() {
  const catalogs = await loadCatalogs();
  const audio = new AudioEngine();
  let options = loadOptions();
  let returnScreen = "screen-menu";
  let game = null;

  applyGlobalConfig(catalogs.config);
  applyOptions(options, audio);

  const logView = new LogView(
    document.getElementById("log-output"),
    document.getElementById("cell-banner"),
    document.getElementById("last-output")
  );

  const refreshUI = () => {
    if (!game) return;
    const p = game.player;
    document.getElementById("hud-name").textContent = `${p.name} (${p.className})`;
    const neededXp = xpForNextLevel(p.level);
    const xpPct = Math.min(100, Math.round(((p.xp || 0) / neededXp) * 100));
    document.getElementById("hud-level-text").textContent = `Lv ${p.level}`;
    document.getElementById("hud-xp-fill").style.width = `${xpPct}%`;
    document.getElementById("hud-xp-text").textContent = `${p.xp || 0}/${neededXp}`;
    const ptsBadge = document.getElementById("hud-attr-pts");
    const pts = p.attributePoints || 0;
    ptsBadge.hidden = pts <= 0;
    ptsBadge.textContent = `+${pts} pt`;
    document.getElementById("hud-hp").textContent = `HP: ${p.hp}/${p.maxHp}`;
    document.getElementById("hud-stamina").textContent = `STM: ${p.stamina}/${p.maxStamina}`;
    const manaEl = document.getElementById("hud-mana");
    manaEl.hidden = p.maxMana === 0;
    manaEl.textContent = `MP: ${p.mana}/${p.maxMana}`;
    document.getElementById("hud-ac").textContent = `AC: ${p.ac}`;

    const mapContainer = document.getElementById("map-container");
    if (options.renderer !== "none") {
      renderMap(options.renderer, mapContainer, game.world, p);
    } else {
      mapContainer.innerHTML = "";
    }
    logView.setBanner(game.describeCurrentCell());
  };

  const runCommand = async (raw) => {
    if (!game) return;
    logView.append(`> ${raw}`, "cmd");
    const res = game.execute(raw);

    if (res.clearLog) logView.clear();
    for (const s of res.sounds) audio.play(s);
    for (const entry of res.logs) logView.append(entry.text, entry.kind);
    if (!res.clearLog) logView.setLastOutput(raw, res.logs);

    if (res.openPanel === "help") windows.showHelp();
    if (res.openPanel === "stats") windows.showStats(game.player);
    if (res.openPanel === "inventory") windows.showInventory(game.player);
    if (res.openPanel === "save") {
      const ok = saveGameState(game.player, game.world);
      logView.append(ok ? "Game saved." : "Could not save game.", ok ? "success" : "warn");
    }
    if (res.openPanel === "quit") openPauseMenu();
    if (res.openPanel === "slain") {
      inlineDialog.close();
      windows.showSlainModal({ onQuit: quitToMainMenu });
    }

    if (res.startDialog) {
      const dialogData = await fetchJson(`data/dialogs/${res.startDialog}.json`);
      inlineDialog.open(dialogData, game.player);
    }

    if (res.transitionWorld) {
      inlineDialog.close();
      const { worldId, spawn, message } = res.transitionWorld;
      const nextWorld = await getOrLoadWorld(worldId);
      game.world = nextWorld;
      game.player.x = spawn?.x ?? nextWorld.spawn.x;
      game.player.y = spawn?.y ?? nextWorld.spawn.y;
      game.player.sitting = false;
      const transitionMsg = message || `You arrive at ${nextWorld.name}.`;
      logView.append(transitionMsg, "success");
      const desc = game.describeCurrentCell();
      logView.append(desc, "info");
      logView.setLastOutput(raw, [
        { text: transitionMsg, kind: "success" },
        { text: desc, kind: "info", isCellDescription: true },
      ]);
    }

    const cell = game.world.getCell(game.player.x, game.player.y);
    audio.setAmbient(cell?.ambientSound || game.world.defaultAmbient);
    refreshUI();
  };

  const windows = new WindowManager({
    catalogs,
    onCommand: runCommand,
    onRefresh: refreshUI,
  });

  const inlineDialog = new InlineDialogView(
    document.getElementById("inline-dialog"),
    catalogs,
    {
      onRefresh: refreshUI,
      onLog: (text, kind) => logView.append(text, kind),
      onFocusInput: () => document.getElementById("command-input").focus(),
    }
  );

  const worldCache = new Map();

  const getOrLoadWorld = async (worldId, savedState = null) => {
    if (!savedState && worldCache.has(worldId)) {
      return worldCache.get(worldId);
    }
    const [worldData, buildingsData] = await Promise.all([
      fetchJson(`data/worlds/${worldId}/world.json`),
      fetchJson(`data/worlds/${worldId}/buildings.json`),
    ]);
    const world = new World(worldData, buildingsData, catalogs.props, catalogs.npcs);
    if (savedState?.npcs) {
      for (const sn of savedState.npcs) {
        const target = world.npcs.find((n) => n.instanceId === sn.instanceId);
        if (target) Object.assign(target, sn);
      }
    }
    if (savedState?.skulls) {
      for (const sk of savedState.skulls) {
        const c = world.getCell(sk.x, sk.y);
        if (c) c.skull = true;
      }
    }
    worldCache.set(worldId, world);
    return world;
  };

  const startWorld = async (player, savedState = null) => {
    worldCache.clear();
    const worldId = savedState?.worldId || "starter-village";
    const world = await getOrLoadWorld(worldId, savedState);
    if (!savedState) {
      player.x = world.spawn.x;
      player.y = world.spawn.y;
    }
    game = new GameEngine({ world, player, catalogs });
    inlineDialog.close();
    logView.clear();
    logView.append(`Welcome to ${world.name}, ${player.name}. Type "help" for commands.`, "success");
    showScreen("screen-game");
    refreshUI();
    document.getElementById("command-input").focus();
  };

  // Menu buttons
  const continueBtn = document.getElementById("btn-continue-game");
  continueBtn.hidden = !hasSavedGame();
  continueBtn.addEventListener("click", () => {
    const saved = loadGameState();
    if (saved?.player) startWorld(saved.player, saved);
  });

  document.getElementById("btn-start-game").addEventListener("click", () => {
    audio.play("ui");
    showScreen("screen-creator");
  });

  document.getElementById("btn-open-options").addEventListener("click", () => {
    returnScreen = "screen-menu";
    showScreen("screen-options");
  });

  document.getElementById("btn-game-options").addEventListener("click", () => {
    returnScreen = "screen-game";
    showScreen("screen-options");
  });

  // Options bindings
  const optTheme = document.getElementById("opt-theme");
  const optRenderer = document.getElementById("opt-renderer");
  const optAudio = document.getElementById("opt-audio");
  const optMobile = document.getElementById("opt-mobile");
  optTheme.value = options.theme;
  optRenderer.value = options.renderer;
  optAudio.checked = options.audioEnabled;
  optMobile.checked = options.mobileControls;

  const updateOpts = () => {
    options = {
      theme: optTheme.value,
      renderer: optRenderer.value,
      audioEnabled: optAudio.checked,
      mobileControls: optMobile.checked,
    };
    saveOptions(options);
    applyGlobalConfig(catalogs.config);
  applyOptions(options, audio);
    refreshUI();
  };
  [optTheme, optRenderer, optAudio, optMobile].forEach((el) =>
    el.addEventListener("change", updateOpts)
  );
  document.getElementById("btn-options-back").addEventListener("click", () => {
    showScreen(returnScreen);
  });

  // Character Creator
  new CharacterCreator({
    races: catalogs.races,
    classes: catalogs.classes,
    skills: catalogs.skills,
    items: catalogs.items,
    onComplete: (player) => startWorld(player),
    onBack: () => showScreen("screen-menu"),
  });

  // Game UI controls
  const cmdInput = document.getElementById("command-input");
  const suggestionsEl = document.getElementById("command-suggestions");
  const cmdHistory = new CommandHistory(30);
  let activeSuggestionIdx = -1;
  let currentSuggestions = [];

  const renderSuggestions = () => {
    if (!game || inlineDialog.isActive()) {
      suggestionsEl.hidden = true;
      suggestionsEl.innerHTML = "";
      return;
    }
    currentSuggestions = game.getSuggestions(cmdInput.value);
    activeSuggestionIdx = -1;
    if (!currentSuggestions.length) {
      suggestionsEl.hidden = true;
      suggestionsEl.innerHTML = "";
      return;
    }
    suggestionsEl.innerHTML = "";
    currentSuggestions.forEach((s, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `suggestion-item hl-${s.kind}`;
      btn.textContent = s.label;
      btn.addEventListener("click", () => {
        cmdInput.value = s.fill;
        renderSuggestions();
        cmdInput.focus();
      });
      btn.dataset.idx = String(idx);
      suggestionsEl.appendChild(btn);
    });
    suggestionsEl.hidden = false;
  };

  cmdInput.addEventListener("input", () => {
    cmdHistory.resetCursor();
    renderSuggestions();
  });
  cmdInput.addEventListener("keydown", (e) => {
    if (suggestionsEl.hidden || !currentSuggestions.length) {
      if (e.key === "Tab") {
        e.preventDefault();
        return;
      }
      if (e.key === "ArrowUp") {
        const prev = cmdHistory.previous(cmdInput.value);
        if (prev !== null) {
          e.preventDefault();
          cmdInput.value = prev;
        }
      } else if (e.key === "ArrowDown") {
        const nxt = cmdHistory.next();
        if (nxt !== null) {
          e.preventDefault();
          cmdInput.value = nxt;
        }
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      activeSuggestionIdx = (activeSuggestionIdx + 1) % currentSuggestions.length;
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      activeSuggestionIdx =
        (activeSuggestionIdx - 1 + currentSuggestions.length) % currentSuggestions.length;
    } else if (e.key === "Tab") {
      e.preventDefault();
      const pick = currentSuggestions[activeSuggestionIdx >= 0 ? activeSuggestionIdx : 0];
      if (pick) {
        cmdInput.value = pick.fill;
        renderSuggestions();
      }
      return;
    } else if (e.key === "Enter" && activeSuggestionIdx >= 0) {
      e.preventDefault();
      cmdInput.value = currentSuggestions[activeSuggestionIdx].fill;
      renderSuggestions();
      return;
    } else {
      return;
    }
    suggestionsEl.querySelectorAll(".suggestion-item").forEach((el, idx) => {
      el.classList.toggle("active", idx === activeSuggestionIdx);
    });
  });

  document.getElementById("command-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = cmdInput.value;
    cmdInput.value = "";
    renderSuggestions();
    if (inlineDialog.isActive()) {
      inlineDialog.handleInput(val);
      return;
    }
    cmdHistory.push(val);
    runCommand(val);
  });

  document.getElementById("btn-toggle-stats").addEventListener("click", () => {
    if (game) windows.showStats(game.player);
  });
  document.getElementById("btn-toggle-inv").addEventListener("click", () => {
    if (game) windows.showInventory(game.player);
  });
  document.getElementById("btn-toggle-help").addEventListener("click", () => windows.showHelp());
  document.getElementById("btn-save-game").addEventListener("click", () => runCommand("save"));

  document.getElementById("mobile-controls").addEventListener("click", (e) => {
    const cmd = e.target.closest("button")?.dataset.cmd;
    if (cmd) runCommand(cmd);
  });

  const quitToMainMenu = () => {
    inlineDialog.close();
    game = null;
    audio.setAmbient(null);
    continueBtn.hidden = !hasSavedGame();
    showScreen("screen-menu");
  };

  const openPauseMenu = () => {
    windows.showPauseMenu({
      onSave: () => runCommand("save"),
      onOptions: () => {
        returnScreen = "screen-game";
        showScreen("screen-options");
      },
      onQuit: quitToMainMenu,
    });
  };

  // Keyboard shortcuts for windows (Escape closes modal/dialog, or opens Game Menu)
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (windows.isOpen()) {
      windows.close();
      document.getElementById("command-input").focus();
    } else if (inlineDialog.isActive()) {
      inlineDialog.close();
      document.getElementById("command-input").focus();
    } else if (document.getElementById("screen-game").classList.contains("active")) {
      openPauseMenu();
    }
  });
}

init().catch((err) => {
  console.error(err);
  const menu = document.querySelector(".menu-card");
  if (menu) {
    const warn = document.createElement("p");
    warn.className = "log-danger";
    warn.style.marginTop = "1rem";
    warn.textContent =
      window.location.protocol === "file:"
        ? "Cannot load game data over file://. Run ./server.sh (or python3 -m http.server) and open http://localhost:8000."
        : `Failed to initialize game: ${err.message}`;
    menu.appendChild(warn);
  }
});
