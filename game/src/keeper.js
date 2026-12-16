// keeper.js — Old Bram, the lighthouse keeper who remembers.
// He tracks every miss, hint and streak across all 14 scenes and
// comments on the running totals, so the hunt has a memory.

export class Keeper {
  constructor() {
    this.totalMisses = 0;
    this.totalHints = 0;
    this.totalFound = 0;
    this.bestStreak = 0;
    this.scenesCleared = 0;
    this.log = [];
  }

  note(text) {
    this.log.unshift(text);
    this.log = this.log.slice(0, 4);
  }

  logHtml() {
    if (!this.log.length) return "<b>The keeper's log</b><br>Nothing yet. Make it interesting.";
    return "<b>The keeper's log</b><br>" + this.log.join("<br>");
  }

  onSceneStart(scene, index, mode) {
    const modeLine = mode === "rush"
      ? "Clock's running, mind. Finds buy seconds, misses burn them."
      : mode === "zen"
        ? "No clock, no failing. Just you and the two pictures."
        : "Three misses and I blow the lamp out on this scene.";
    return `Scene ${index + 1} of 14: ${scene.name}, ${scene.place}. Seven lies hide here. ${modeLine}`;
  }

  onFind(label, streak, remain) {
    this.totalFound++;
    this.bestStreak = Math.max(this.bestStreak, streak);
    this.note(`Found: ${label}. (${this.totalFound} found all told)`);
    if (remain === 0) return `That's the last of them — ${label}. Clean as a trimmed wick.`;
    if (streak >= 4) return `${streak} in a row! ${label}. Even the gulls are impressed. ${remain} remain.`;
    if (streak === 3) return `Three straight — ${label}. You're reading the bay like I do. ${remain} remain.`;
    if (remain === 1) return `One left. ${label} was sneaky; the last one is sneakier.`;
    return `Aye — ${label}. ${remain} remain.`;
  }

  onMiss(missesThisScene, missesLeft) {
    this.totalMisses++;
    this.note(`Miss #${this.totalMisses} of the watch. I wrote it down.`);
    if (missesLeft === 0) return "That's three misses. Lamp's out on this scene — try her again.";
    if (this.totalMisses === 1) return "First miss of the watch. I've noted it in the log, as I note everything.";
    if (missesThisScene === 2) return `Two misses here, ${missesLeft} left. Slow down; the differences aren't fleeing.`;
    return `No. That's miss number ${this.totalMisses} all told — yes, I keep count. ${missesLeft} left here.`;
  }

  onHint(hintsLeft, remain) {
    this.totalHints++;
    this.note(`Hint taken (${this.totalHints} so far). The ring pulses near one of the ${remain} left.`);
    if (hintsLeft === 0) return "Last hint spent. The ring pulses near one that's left — the rest is your eyes.";
    return `Hint ${this.totalHints} of the watch. Follow the dashed ring; ${hintsLeft} hints remain here.`;
  }

  onSceneClear(scene, stars, seconds, misses, hints) {
    this.scenesCleared++;
    this.note(`Cleared ${scene.name}: ${"★".repeat(stars)}${"☆".repeat(3 - stars)} in ${seconds}s.`);
    const memory = this.totalMisses === 0
      ? "Not one miss on the whole watch so far. Remarkable."
      : `For the record: ${this.totalMisses} misses and ${this.totalHints} hints across ${this.scenesCleared} cleared scene${this.scenesCleared === 1 ? "" : "s"}. Best streak ${this.bestStreak}.`;
    return `${scene.name} is true again — ${"★".repeat(stars)}${"☆".repeat(3 - stars)}. ${memory}`;
  }

  onFail(scene) {
    this.note(`Failed ${scene.name}. The twin keeps its secrets a while longer.`);
    return `${scene.name} beat you this time. ${this.totalMisses} misses on the watch so far — shake it off and retry.`;
  }

  summaryLines() {
    return [
      `Scenes cleared: ${this.scenesCleared} of 14`,
      `Differences found: ${this.totalFound} of 98`,
      `Misses remembered: ${this.totalMisses}`,
      `Hints taken: ${this.totalHints}`,
      `Best streak: ${this.bestStreak} in a row`,
    ];
  }
}
