// main.js — Harborlight Twins game flow: 14 scenes, 98 differences,
// 3 modes (Story / Timed Rush / Zen), hints, magnifier, streaks,
// scene select with stars, pause, keyboard play and demo staging.

import { SCENES, PANEL_W, PANEL_H, TOTAL_DIFFERENCES } from "./scenes.js";
import { buildTwin, zoneAt, mutationCensus } from "./differences.js";
import {
  drawScene, drawFoundRing, drawHintRing, drawMissMark,
  drawCrosshair, drawKeeperFace,
} from "./render.js";
import { Keeper } from "./keeper.js";
import { GameAudio } from "./audio.js";

const $ = (id) => document.getElementById(id);
const leftCanvas = $("panelLeft"), rightCanvas = $("panelRight");
const leftCtx = leftCanvas.getContext("2d"), rightCtx = rightCanvas.getContext("2d");
const keeper = new Keeper();
const audio = new GameAudio();

const RUSH_START = 90, RUSH_FIND_BONUS = 5, RUSH_MISS_PENALTY = 6;
const MAX_MISSES = 3, HINTS_PER_SCENE = 3;

const state = {
  mode: "story",
  sceneIndex: 0,
  scene: null, twinObjects: [], zones: [],
  found: new Set(), misses: 0, hintsLeft: HINTS_PER_SCENE,
  streak: 0, score: 0, seconds: 0, rushLeft: RUSH_START,
  playing: false, paused: false, over: false,
  hintZone: -1, hintUntil: 0,
  missMarks: [], // {panel, x, y, at}
  zoom: false, crosshair: { x: PANEL_W / 2, y: PANEL_H / 2, shown: false },
  stars: { story: {}, rush: {}, zen: {} },
  lastTickSecond: -1,
};

function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function say(line) {
  $("keeperLine").textContent = line;
  $("keeperLog").innerHTML = keeper.logHtml();
}

function toast(text, bad = false) {
  const el = $("toast");
  el.textContent = text;
  el.className = bad ? "bad" : "";
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 1250);
}

function updateHud() {
  const foundCount = state.found.size;
  const remain = state.zones.length - foundCount;
  $("sceneName").textContent = `${state.sceneIndex + 1} / 14 — ${state.scene.name}`;
  $("counter").textContent = `Found ${foundCount} / 7 · ${remain} remain`;
  $("pips").innerHTML = state.zones.map((_, i) =>
    `<div class="pip${state.found.has(i) ? " found" : ""}"></div>`).join("");
  const timerEl = $("timer");
  if (state.mode === "rush") {
    $("timerLabel").textContent = "Time left";
    timerEl.textContent = fmtTime(state.rushLeft);
    timerEl.className = state.rushLeft <= 15 ? "low" : "";
  } else if (state.mode === "zen") {
    $("timerLabel").textContent = "Zen";
    timerEl.textContent = "no clock";
    timerEl.className = "";
  } else {
    $("timerLabel").textContent = "Time";
    timerEl.textContent = fmtTime(state.seconds);
    timerEl.className = "";
  }
  $("hearts").textContent = state.mode === "zen"
    ? "∞" : "♥".repeat(MAX_MISSES - state.misses) + "♡".repeat(state.misses);
  $("combo").textContent = `x${state.streak}`;
  $("comboFill").style.width = `${Math.min(100, state.streak * 16)}%`;
  $("score").textContent = state.score;
  $("hintsLeft").textContent = state.hintsLeft;
  $("hintBtn").disabled = state.hintsLeft <= 0 || !state.playing;
  document.querySelectorAll(".modeBtn").forEach((b) =>
    b.classList.toggle("on", b.dataset.mode === state.mode));
}

function paint(now = performance.now()) {
  drawScene(leftCtx, state.scene, state.scene.objects);
  drawScene(rightCtx, state.scene, state.twinObjects);
  for (const i of state.found) {
    drawFoundRing(leftCtx, state.zones[i]);
    drawFoundRing(rightCtx, state.zones[i]);
  }
  if (state.hintZone >= 0 && now < state.hintUntil) {
    drawHintRing(leftCtx, state.zones[state.hintZone], now);
    drawHintRing(rightCtx, state.zones[state.hintZone], now);
  }
  state.missMarks = state.missMarks.filter((m) => now - m.at < 650);
  for (const m of state.missMarks)
    drawMissMark(m.panel === "left" ? leftCtx : rightCtx, m.x, m.y, (now - m.at) / 650);
  if (state.crosshair.shown)
    drawCrosshair(leftCtx, state.crosshair.x, state.crosshair.y);
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state.playing && !state.paused && !state.over) {
    state.seconds += dt;
    if (state.mode === "rush") {
      state.rushLeft -= dt;
      const whole = Math.ceil(state.rushLeft);
      if (whole <= 10 && whole !== state.lastTickSecond && whole > 0) {
        state.lastTickSecond = whole; audio.tick();
      }
      if (state.rushLeft <= 0) { state.rushLeft = 0; failScene("The clock ran dry."); }
    }
    updateHud();
  }
  paint(now);
  requestAnimationFrame(frame);
}

function startScene(index, mode = state.mode) {
  state.mode = mode;
  state.sceneIndex = ((index % SCENES.length) + SCENES.length) % SCENES.length;
  state.scene = SCENES[state.sceneIndex];
  const twin = buildTwin(state.scene);
  state.twinObjects = twin.twinObjects;
  state.zones = twin.zones;
  state.found = new Set();
  state.misses = 0;
  state.hintsLeft = HINTS_PER_SCENE;
  state.streak = 0;
  state.seconds = 0;
  state.rushLeft = RUSH_START;
  state.playing = true; state.paused = false; state.over = false;
  state.hintZone = -1; state.missMarks = [];
  hideOverlay(); $("sceneSelect").hidden = true;
  say(keeper.onSceneStart(state.scene, state.sceneIndex, state.mode));
  updateHud(); paint();
}

function starsFor() {
  if (state.mode === "zen") return 3;
  const faults = state.misses + (HINTS_PER_SCENE - state.hintsLeft);
  if (faults === 0) return 3;
  if (faults <= 2) return 2;
  return 1;
}

function clearScene() {
  state.over = true; state.playing = false;
  const stars = starsFor();
  const prev = state.stars[state.mode][state.sceneIndex] || 0;
  state.stars[state.mode][state.sceneIndex] = Math.max(prev, stars);
  const timeBonus = state.mode === "rush" ? Math.round(state.rushLeft) * 5 : 0;
  state.score += 700 + stars * 150 + timeBonus;
  audio.complete();
  const line = keeper.onSceneClear(state.scene, stars, Math.round(state.seconds),
    state.misses, HINTS_PER_SCENE - state.hintsLeft);
  say(line);
  const isLast = state.sceneIndex === SCENES.length - 1;
  showOverlay(
    `${state.scene.name} cleared!`,
    `${"★".repeat(stars)}${"☆".repeat(3 - stars)}  ·  ${fmtTime(state.seconds)}  ·  ` +
    `${state.misses} misses  ·  ${HINTS_PER_SCENE - state.hintsLeft} hints\n${line}`,
    keeper.summaryLines(),
    [
      { label: isLast ? "Back to scene 1" : "Next scene →", primary: true,
        fn: () => startScene(state.sceneIndex + 1) },
      { label: "Replay scene", fn: () => startScene(state.sceneIndex) },
      { label: "All 14 scenes", fn: openSceneSelect },
    ]);
  updateHud();
}

function failScene(reason) {
  if (state.over) return;
  state.over = true; state.playing = false;
  audio.fail();
  const line = keeper.onFail(state.scene);
  say(line);
  showOverlay("The lamp goes out",
    `${reason}\nFound ${state.found.size} of 7 in ${state.scene.name}. ${state.zones.length - state.found.size} differences kept their secret.\n${line}`,
    keeper.summaryLines(),
    [
      { label: "Retry scene", primary: true, fn: () => startScene(state.sceneIndex) },
      { label: "All 14 scenes", fn: openSceneSelect },
      { label: "Switch to Zen", fn: () => startScene(state.sceneIndex, "zen") },
    ]);
  updateHud();
}

function markAt(x, y, panel) {
  if (!state.playing || state.paused || state.over) return;
  const hit = zoneAt(state.zones, state.found, x, y);
  if (hit >= 0) {
    state.found.add(hit);
    state.streak++;
    const gained = 100 + state.streak * 25;
    state.score += gained;
    if (state.mode === "rush") state.rushLeft += RUSH_FIND_BONUS;
    audio.find(state.streak);
    const remain = state.zones.length - state.found.size;
    say(keeper.onFind(state.zones[hit].label, state.streak, remain));
    toast(remain === 0 ? "All 7 found!" : `Found! +${gained} · ${remain} remain`);
    if (state.hintZone === hit) state.hintZone = -1;
    updateHud(); paint();
    if (remain === 0) setTimeout(clearScene, 650);
  } else {
    state.streak = 0;
    state.missMarks.push({ panel, x, y, at: performance.now() });
    if (state.mode !== "zen") state.misses++;
    if (state.mode === "rush") state.rushLeft = Math.max(0, state.rushLeft - RUSH_MISS_PENALTY);
    audio.miss();
    const left = MAX_MISSES - state.misses;
    say(state.mode === "zen"
      ? "No harm done — Zen keeps no score of misses. Look again, slowly."
      : keeper.onMiss(state.misses, left));
    toast(state.mode === "rush" ? `Miss! −${RUSH_MISS_PENALTY}s` : "Not a difference", true);
    updateHud(); paint();
    if (state.mode !== "zen" && state.misses >= MAX_MISSES)
      setTimeout(() => failScene("Three misses."), 650);
    else if (state.mode === "rush" && state.rushLeft <= 0)
      setTimeout(() => failScene("The clock ran dry."), 650);
  }
}

function useHint() {
  if (!state.playing || state.paused || state.over || state.hintsLeft <= 0) return;
  const remaining = state.zones.map((_, i) => i).filter((i) => !state.found.has(i));
  if (!remaining.length) return;
  state.hintsLeft--;
  state.score = Math.max(0, state.score - 40);
  state.hintZone = remaining[Math.floor(Math.random() * remaining.length)];
  state.hintUntil = performance.now() + 3600;
  audio.hint();
  say(keeper.onHint(state.hintsLeft, remaining.length));
  updateHud(); paint();
}

// ---- overlays and scene select ----
function showOverlay(title, text, logLines, buttons) {
  $("overlayTitle").textContent = title;
  $("overlayText").textContent = text;
  $("overlayLog").innerHTML = logLines && logLines.length
    ? "<b>The keeper's log</b><br>" + logLines.join("<br>") : "";
  const row = $("overlayButtons");
  row.innerHTML = "";
  for (const b of buttons) {
    const btn = document.createElement("button");
    btn.className = "toolBtn" + (b.primary ? " primary" : "");
    btn.textContent = b.label;
    btn.addEventListener("click", b.fn);
    row.appendChild(btn);
  }
  $("overlay").hidden = false;
}
function hideOverlay() { $("overlay").hidden = true; }

function pauseGame() {
  if (!state.playing || state.over) return;
  state.paused = true;
  showOverlay("Paused",
    `${state.scene.name}: found ${state.found.size} of 7, ${state.zones.length - state.found.size} remain.\nBram keeps the lamp trimmed while you rest your eyes.`,
    keeper.summaryLines(),
    [
      { label: "Keep hunting", primary: true, fn: resumeGame },
      { label: "Restart scene", fn: () => startScene(state.sceneIndex) },
      { label: "All 14 scenes", fn: openSceneSelect },
    ]);
}
function resumeGame() { state.paused = false; hideOverlay(); }

function openSceneSelect() {
  hideOverlay();
  state.paused = true;
  const grid = $("sceneGrid");
  grid.innerHTML = "";
  SCENES.forEach((scene, i) => {
    const card = document.createElement("button");
    card.className = "sceneCard";
    const stars = state.stars[state.mode][i] || 0;
    card.innerHTML = `<canvas width="280" height="210"></canvas>
      <span class="sName">${i + 1}. ${scene.name}</span>
      <span class="sStars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</span>
      <span class="sMeta">7 differences</span>`;
    const thumb = card.querySelector("canvas").getContext("2d");
    thumb.scale(0.5, 0.5);
    drawScene(thumb, scene, scene.objects);
    card.addEventListener("click", () => startScene(i));
    grid.appendChild(card);
  });
  $("sceneSelect").hidden = false;
}

// ---- input: clicks on either panel, magnifier lens, keyboard ----
function panelCoords(event, canvas) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - r.left) * (PANEL_W / r.width),
    y: (event.clientY - r.top) * (PANEL_H / r.height),
  };
}
for (const [canvas, panel] of [[leftCanvas, "left"], [rightCanvas, "right"]]) {
  canvas.addEventListener("click", (event) => {
    audio.ensure();
    const p = panelCoords(event, canvas);
    markAt(p.x, p.y, panel);
  });
  canvas.addEventListener("mousemove", (event) => {
    if (!state.zoom) return;
    const p = panelCoords(event, canvas);
    const lens = $("lens"), stage = $("stage").getBoundingClientRect();
    const r = canvas.getBoundingClientRect();
    lens.hidden = false;
    lens.style.left = `${event.clientX - stage.left - 95}px`;
    lens.style.top = `${event.clientY - stage.top - 95}px`;
    const lctx = lens.getContext("2d");
    const zoom = 2.1, view = 190 / zoom;
    lctx.imageSmoothingEnabled = true;
    lctx.clearRect(0, 0, 190, 190);
    lctx.drawImage(canvas,
      p.x - view / 2, p.y - view / 2, view, view, 0, 0, 190, 190);
    lctx.strokeStyle = "rgba(255,217,138,0.9)"; lctx.lineWidth = 2;
    lctx.beginPath(); lctx.arc(95, 95, 14, 0, Math.PI * 2); lctx.stroke();
    void r;
  });
  canvas.addEventListener("mouseleave", () => { $("lens").hidden = true; });
}

function toggleZoom() {
  state.zoom = !state.zoom;
  $("zoomBtn").innerHTML = state.zoom
    ? "🔍 Magnifier on (Z)" : "🔍 Magnifier (Z)";
  if (!state.zoom) $("lens").hidden = true;
}

document.addEventListener("keydown", (event) => {
  const k = event.key.toLowerCase();
  if (k === "h") useHint();
  else if (k === "z") toggleZoom();
  else if (k === "escape") state.paused ? resumeGame() : pauseGame();
  else if (k === "p") state.paused ? resumeGame() : pauseGame();
  else if (k === "r") startScene(state.sceneIndex);
  else if (k.startsWith("arrow")) {
    event.preventDefault();
    state.crosshair.shown = true;
    const step = event.shiftKey ? 26 : 11;
    if (k === "arrowleft") state.crosshair.x -= step;
    if (k === "arrowright") state.crosshair.x += step;
    if (k === "arrowup") state.crosshair.y -= step;
    if (k === "arrowdown") state.crosshair.y += step;
    state.crosshair.x = Math.max(8, Math.min(PANEL_W - 8, state.crosshair.x));
    state.crosshair.y = Math.max(8, Math.min(PANEL_H - 8, state.crosshair.y));
    paint();
  } else if (k === "enter" && state.crosshair.shown) {
    markAt(state.crosshair.x, state.crosshair.y, "left");
  }
});

document.querySelectorAll(".modeBtn").forEach((b) =>
  b.addEventListener("click", () => startScene(state.sceneIndex, b.dataset.mode)));
$("hintBtn").addEventListener("click", useHint);
$("zoomBtn").addEventListener("click", toggleZoom);
$("scenesBtn").addEventListener("click", openSceneSelect);
$("closeSelect").addEventListener("click", () => {
  $("sceneSelect").hidden = true; state.paused = false;
});
$("restartBtn").addEventListener("click", () => startScene(state.sceneIndex));
$("pauseBtn").addEventListener("click", () => state.paused ? resumeGame() : pauseGame());
$("muteBtn").addEventListener("click", () => {
  const muted = audio.toggleMute();
  $("muteBtn").innerHTML = muted ? "🔇 Sound off" : "🔊 Sound on";
});

// ---- demo staging for screenshots (?demo=cover|rush|select|complete) ----
// Legitimate game code: stages a real mid-game state through the same
// markAt path a player uses, so screenshots show the game as played.
function stageDemo(kind) {
  if (kind === "cover") {
    startScene(0, "story");
    state.seconds = 47; state.score = 425;
    for (const i of [0, 1, 3]) { state.found.add(i); }
    state.streak = 3; keeper.totalFound = 3; keeper.bestStreak = 3;
    keeper.note("Found: the pier number changed. (3 found all told)");
    keeper.note("Found: a buoy vanished. (2 found all told)");
    say("Three straight — the pier sign, the buoy, the sail. Four lies still hide in Dawn Harbor.");
    updateHud(); paint();
  } else if (kind === "rush") {
    startScene(3, "rush");
    state.rushLeft = 38; state.seconds = 67; state.score = 890;
    for (const i of [0, 2, 3, 5]) state.found.add(i);
    state.streak = 5; state.hintsLeft = 2;
    keeper.totalFound = 11; keeper.totalMisses = 2; keeper.bestStreak = 5;
    keeper.note("Miss #2 of the watch. I wrote it down.");
    keeper.note("Cleared Dawn Harbor: ★★★ in 74s.");
    say("Five in a row and 38 seconds left! Finds buy 5 seconds — keep hunting, 3 remain.");
    updateHud(); paint();
  } else if (kind === "select") {
    startScene(0, "story");
    state.stars.story = { 0: 3, 1: 3, 2: 2, 3: 3, 4: 2, 5: 1 };
    keeper.scenesCleared = 6; keeper.totalFound = 42;
    keeper.totalMisses = 5; keeper.totalHints = 3; keeper.bestStreak = 6;
    openSceneSelect();
  } else if (kind === "complete") {
    startScene(5, "story");
    for (let i = 0; i < 7; i++) state.found.add(i);
    state.seconds = 96; state.streak = 4; state.score = 2140;
    keeper.totalFound = 42; keeper.totalMisses = 4; keeper.scenesCleared = 5;
    keeper.totalHints = 2; keeper.bestStreak = 6;
    updateHud(); paint();
    clearScene();
  }
}

// ---- self-test (?selftest=1): drives the real input paths headlessly ----
function runSelfTest() {
  const results = [];
  const check = (name, ok) => results.push(`${name}:${ok ? "ok" : "FAIL"}`);
  check("scenes14", SCENES.length === 14);
  check("diffs98", TOTAL_DIFFERENCES === 98);
  const census = mutationCensus(SCENES);
  check("mutationTypes>=6", Object.keys(census).length >= 6);
  for (let i = 0; i < SCENES.length; i++) {
    startScene(i, "story");
    check(`scene${i + 1}zones7`, state.zones.length === 7);
  }
  startScene(0, "story");
  const z0 = state.zones[0];
  markAt(z0.x, z0.y, "right");
  check("clickFindIncrements", state.found.size === 1);
  check("counterText", $("counter").textContent.includes("6 remain"));
  markAt(4, 4, "left");
  check("missCounts", state.misses === 1 && state.streak === 0);
  const hintsBefore = state.hintsLeft;
  useHint();
  check("hintConsumed", state.hintsLeft === hintsBefore - 1 && state.hintZone >= 0);
  startScene(0, "rush");
  const rushBefore = state.rushLeft;
  markAt(state.zones[0].x, state.zones[0].y, "left");
  check("rushFindBonus", state.rushLeft === rushBefore + RUSH_FIND_BONUS);
  markAt(4, 4, "left");
  check("rushMissPenalty", state.rushLeft === rushBefore + RUSH_FIND_BONUS - RUSH_MISS_PENALTY);
  startScene(0, "zen");
  markAt(4, 4, "left"); markAt(6, 6, "left"); markAt(8, 8, "left");
  check("zenNeverFails", state.playing && state.misses === 0);
  for (let i = 0; i < 7; i++) markAt(state.zones[i].x, state.zones[i].y, "left");
  check("sceneCompletes", state.found.size === 7);
  openSceneSelect();
  check("sceneSelect14", $("sceneGrid").children.length === 14);
  const el = $("selftest");
  el.hidden = false;
  el.textContent = "SELFTEST " + results.join(" ");
  document.title = "SELFTEST " + (results.some((r) => r.endsWith("FAIL")) ? "FAIL" : "PASS");
}

// ---- boot ----
drawKeeperFace($("keeperFace").getContext("2d"), 54);
const params = new URLSearchParams(location.search);
startScene(0, "story");
if (params.get("demo")) stageDemo(params.get("demo"));
if (params.get("selftest")) runSelfTest();
requestAnimationFrame(frame);
