// render.js — all canvas painting for Harborlight Twins.
// Scenes are pure vector shapes: no images, no fonts to load, no network.
// Each object kind has one small painter; drawScene paints a whole panel
// with a layered backdrop (sky, two silhouette ridges, water or ground,
// foreground texture and a soft vignette) so both twins share one style.

import { PANEL_W, PANEL_H } from "./scenes.js";

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function hash(text) {
  let h = 2166136261;
  for (const ch of text) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function circle(ctx, x, y, r, fill) {
  ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
function rect(ctx, x, y, w, h, fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
function tri(ctx, x1, y1, x2, y2, x3, y3, fill) {
  ctx.fillStyle = fill; ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill();
}
function line(ctx, x1, y1, x2, y2, stroke, w = 3) {
  ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

// ---- backdrop: sky, distant ridges, ground or water, foreground ----
export function drawBackdrop(ctx, scene) {
  const sky = ctx.createLinearGradient(0, 0, 0, scene.groundY);
  sky.addColorStop(0, scene.sky[0]); sky.addColorStop(1, scene.sky[1]);
  rect(ctx, 0, 0, PANEL_W, PANEL_H, scene.sky[1]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, PANEL_W, scene.groundY + 2);

  // two silhouette ridges, the nearer one darker and lower
  for (const [alpha, maxH, seedXor] of [[0.32, 118, 0], [0.55, 74, 0x77aa]]) {
    const rnd = seeded(hash(scene.name) ^ seedXor);
    ctx.fillStyle = scene.far; ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.moveTo(0, scene.groundY);
    let x = -20;
    while (x < PANEL_W + 20) {
      const w = 52 + rnd() * 76, h = 26 + rnd() * maxH;
      ctx.lineTo(x + w / 2, scene.groundY - h); ctx.lineTo(x + w, scene.groundY);
      x += w;
    }
    ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  }

  const groundGrad = ctx.createLinearGradient(0, scene.groundY, 0, PANEL_H);
  groundGrad.addColorStop(0, scene.ground);
  groundGrad.addColorStop(1, shade(scene.ground, 0.72));
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, scene.groundY, PANEL_W, PANEL_H - scene.groundY);

  if (scene.water) {
    const wr = seeded(hash(scene.name) ^ 0x9e37);
    for (let i = 0; i < 52; i++) {
      const wx = wr() * PANEL_W, wy = scene.groundY + 12 + wr() * (PANEL_H - scene.groundY - 26);
      const len = 14 + wr() * 36;
      ctx.strokeStyle = `rgba(255,255,255,${0.18 + wr() * 0.3})`; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + len / 2, wy - 4, wx + len, wy); ctx.stroke();
    }
    // glitter path where the light hits the water
    const gr = seeded(hash(scene.name) ^ 0x3c6e);
    for (let i = 0; i < 26; i++) {
      const gy = scene.groundY + 10 + gr() * (PANEL_H - scene.groundY - 30);
      const spread = 18 + (gy - scene.groundY) * 0.55;
      const gx = PANEL_W * 0.68 + (gr() - 0.5) * spread * 2;
      ctx.strokeStyle = "rgba(255,233,168,0.5)"; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 8 + gr() * 16, gy); ctx.stroke();
    }
    rect(ctx, 0, scene.groundY, PANEL_W, 7, "rgba(255,255,255,0.45)");
  } else {
    const gr = seeded(hash(scene.name) ^ 0x51f7);
    for (let i = 0; i < 70; i++) {
      circle(ctx, gr() * PANEL_W, scene.groundY + 8 + gr() * (PANEL_H - scene.groundY - 14),
        1.6 + gr() * 2.8, "rgba(0,0,0,0.14)");
    }
    // foreground tufts / pebble strokes along the bottom edge
    const tr = seeded(hash(scene.name) ^ 0x2b4d);
    ctx.strokeStyle = "rgba(0,0,0,0.22)"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
    for (let i = 0; i < 34; i++) {
      const tx = tr() * PANEL_W, ty = PANEL_H - 14 - tr() * 26;
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + 3, ty - 9, tx + 7, ty - 12 - tr() * 6); ctx.stroke();
    }
  }
  rect(ctx, 0, PANEL_H - 16, PANEL_W, 16, scene.shore);
  ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(0, PANEL_H - 16, PANEL_W, 3);
  ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.fillRect(0, PANEL_H - 16, PANEL_W, 2);
}

// ---- one painter per object kind; s = object size, c/c2 = colours ----
const PAINTERS = {
  sun(ctx, o) {
    circle(ctx, 0, 0, o.s * .58, "rgba(255,220,120,0.3)");
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      line(ctx, Math.cos(a) * o.s * .38, Math.sin(a) * o.s * .38,
        Math.cos(a) * o.s * .54, Math.sin(a) * o.s * .54, "#f2a03d", 4);
    }
    circle(ctx, 0, 0, o.s * .34, o.c); circle(ctx, 0, 0, o.s * .26, "#fff3b0");
  },
  moon(ctx, o) {
    circle(ctx, 0, 0, o.s * .52, "rgba(247,234,208,0.22)");
    // true crescent via even-odd fill, so nothing shows through the bite
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.arc(0, 0, o.s * .38, 0, Math.PI * 2);
    ctx.arc(o.s * .21, -o.s * .13, o.s * .32, 0, Math.PI * 2);
    ctx.fill("evenodd");
    circle(ctx, -o.s * .14, o.s * .12, o.s * .05, "rgba(160,140,100,0.55)");
    circle(ctx, -o.s * .2, -o.s * .08, o.s * .035, "rgba(160,140,100,0.55)");
  },
  cloud(ctx, o) {
    ctx.fillStyle = "rgba(90,110,140,0.18)";
    ctx.beginPath(); ctx.ellipse(0, o.s * .2, o.s * .48, o.s * .13, 0, 0, Math.PI * 2); ctx.fill();
    circle(ctx, -o.s * .28, o.s * .06, o.s * .24, o.c);
    circle(ctx, 0, -o.s * .08, o.s * .32, o.c);
    circle(ctx, o.s * .3, o.s * .06, o.s * .24, o.c);
    rect(ctx, -o.s * .5, o.s * .02, o.s, o.s * .2, o.c);
  },
  stars(ctx, o) {
    const rnd = seeded(1234 + o.n * 77);
    for (let i = 0; i < o.n; i++) {
      const x = (rnd() - .5) * o.s * 1.12, y = (rnd() - .5) * o.s * .55, r = 3.6 + rnd() * 3.6;
      circle(ctx, x, y, r * 1.7, "rgba(255,233,168,0.25)");
      tri(ctx, x, y - r, x - r * .4, y + r * .7, x + r * .4, y + r * .7, o.c);
      tri(ctx, x, y + r, x - r * .4, y - r * .7, x + r * .4, y - r * .7, o.c);
    }
  },
  gulls(ctx, o) {
    const rnd = seeded(987 + o.n * 31);
    for (let i = 0; i < o.n; i++) {
      const x = (rnd() - .5) * o.s * 1.15, y = (rnd() - .5) * o.s * .75, w = o.s * .2;
      ctx.strokeStyle = o.c; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x - w, y);
      ctx.quadraticCurveTo(x - w / 2, y - w * .55, x, y);
      ctx.quadraticCurveTo(x + w / 2, y - w * .55, x + w, y); ctx.stroke();
    }
  },
  lighthouse(ctx, o) {
    const w = o.s * .34, h = o.s;
    ctx.save(); ctx.beginPath();
    ctx.moveTo(-w * .62, h * .5); ctx.lineTo(w * .62, h * .5);
    ctx.lineTo(w * .4, -h * .32); ctx.lineTo(-w * .4, -h * .32); ctx.closePath(); ctx.clip();
    rect(ctx, -w, -h * .32, w * 2, h * .82, o.c2 || "#ffffff");
    for (let i = 0; i < 3; i++) rect(ctx, -w, h * .5 - (i * 2 + 1) * h * .17, w * 2, h * .15, o.c);
    rect(ctx, w * .18, -h * .32, w * .5, h * .82, "rgba(0,0,0,0.14)");
    ctx.restore();
    rect(ctx, -w * .5, -h * .42, w, h * .1, "#2e3a4a");           // gallery
    for (let i = 0; i < 5; i++) rect(ctx, -w * .46 + i * w * .21, -h * .5, 2.6, h * .09, "#2e3a4a");
    rect(ctx, -w * .3, -h * .6, w * .6, h * .16, "#ffe9a8");       // lamp room
    rect(ctx, -w * .05, -h * .6, w * .1, h * .16, "#2e3a4a");
    tri(ctx, -w * .44, -h * .6, w * .44, -h * .6, 0, -h * .78, "#2e3a4a");
    const beam = ctx.createLinearGradient(0, -h * .52, o.s * 1.5, -h * .3);
    beam.addColorStop(0, "rgba(255,233,168,0.5)"); beam.addColorStop(1, "rgba(255,233,168,0)");
    ctx.fillStyle = beam; ctx.beginPath();
    ctx.moveTo(w * .3, -h * .57); ctx.lineTo(o.s * 1.5, -h * .64);
    ctx.lineTo(o.s * 1.5, -h * .16); ctx.closePath(); ctx.fill();
    rect(ctx, -w * .16, h * .28, w * .32, h * .22, "#2e3a4a");
    rect(ctx, -w * .09, h * .02, w * .18, h * .13, "#ffe9a8");
  },
  house(ctx, o) {
    rect(ctx, -o.s * .42, -o.s * .05, o.s * .84, o.s * .55, o.c);
    rect(ctx, o.s * .24, -o.s * .05, o.s * .18, o.s * .55, "rgba(0,0,0,0.12)");
    tri(ctx, -o.s * .52, -o.s * .05, o.s * .52, -o.s * .05, 0, -o.s * .52, o.c2 || "#b8543f");
    tri(ctx, 0, -o.s * .52, o.s * .52, -o.s * .05, o.s * .2, -o.s * .05, "rgba(0,0,0,0.16)");
    rect(ctx, o.s * .22, -o.s * .46, o.s * .14, o.s * .24, "#8a8a96");
    circle(ctx, o.s * .3, -o.s * .56, o.s * .07, "rgba(255,255,255,0.75)");
    circle(ctx, o.s * .36, -o.s * .66, o.s * .09, "rgba(255,255,255,0.55)");
    rect(ctx, -o.s * .11, o.s * .14, o.s * .22, o.s * .36, "#5d3a1a");
    circle(ctx, o.s * .05, o.s * .32, o.s * .03, "#f2c14e");
    for (const wx of [-.36, .2]) {
      rect(ctx, wx * o.s, o.s * .08, o.s * .18, o.s * .18, "#ffe9a8");
      line(ctx, (wx + .09) * o.s, o.s * .08, (wx + .09) * o.s, o.s * .26, "#8a6a3f", 2.4);
      line(ctx, wx * o.s, o.s * .17, (wx + .18) * o.s, o.s * .17, "#8a6a3f", 2.4);
    }
  },
  cabin(ctx, o) {
    for (let i = 0; i < 4; i++) rect(ctx, -o.s * .44, -o.s * .02 + i * o.s * .13, o.s * .88, o.s * .1, i % 2 ? o.c : "#9e6e38");
    tri(ctx, -o.s * .56, -o.s * .02, o.s * .56, -o.s * .02, 0, -o.s * .5, o.c2);
    tri(ctx, 0, -o.s * .5, o.s * .56, -o.s * .02, o.s * .24, -o.s * .02, "rgba(0,0,0,0.18)");
    rect(ctx, o.s * .26, -o.s * .4, o.s * .12, o.s * .2, "#6e5a4a");
    circle(ctx, o.s * .34, -o.s * .5, o.s * .06, "rgba(255,255,255,0.8)");
    circle(ctx, o.s * .4, -o.s * .6, o.s * .08, "rgba(255,255,255,0.55)");
    rect(ctx, -o.s * .1, o.s * .12, o.s * .2, o.s * .38, "#3d2812");
    rect(ctx, o.s * .2, o.s * .08, o.s * .18, o.s * .18, "#ffe9a8");
    rect(ctx, -o.s * .38, o.s * .08, o.s * .16, o.s * .16, "#ffe9a8");
  },
  boat(ctx, o) {
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.moveTo(-o.s * .52, -o.s * .12); ctx.lineTo(o.s * .52, -o.s * .12);
    ctx.quadraticCurveTo(o.s * .44, o.s * .22, o.s * .3, o.s * .34);
    ctx.lineTo(-o.s * .3, o.s * .34);
    ctx.quadraticCurveTo(-o.s * .44, o.s * .22, -o.s * .52, -o.s * .12);
    ctx.closePath(); ctx.fill();
    rect(ctx, -o.s * .52, -o.s * .2, o.s * 1.04, o.s * .09, "#5d3a1a");
    rect(ctx, -o.s * .34, o.s * .12, o.s * .68, o.s * .07, "rgba(255,255,255,0.5)");
    rect(ctx, -o.s * .17, -o.s * .44, o.s * .34, o.s * .26, "#f2e3c6");
    tri(ctx, -o.s * .21, -o.s * .44, o.s * .21, -o.s * .44, 0, -o.s * .58, "#b8543f");
    rect(ctx, -o.s * .09, -o.s * .37, o.s * .18, o.s * .15, "#3f6d9e");
  },
  sailboat(ctx, o) {
    line(ctx, 0, -o.s * .58, 0, o.s * .18, "#5d3a1a", 4);
    tri(ctx, o.s * .04, -o.s * .56, o.s * .04, o.s * .12, o.s * .44, o.s * .12, o.c2 || "#e84c3d");
    tri(ctx, o.s * .04, -o.s * .56, o.s * .44, o.s * .12, o.s * .2, o.s * .12, "rgba(0,0,0,0.14)");
    tri(ctx, -o.s * .04, -o.s * .48, -o.s * .04, o.s * .12, -o.s * .36, o.s * .12, o.c);
    tri(ctx, 0, -o.s * .58, o.s * .2, -o.s * .52, 0, -o.s * .46, "#f2c14e");
    ctx.fillStyle = "#7a4a2e"; ctx.beginPath();
    ctx.moveTo(-o.s * .48, o.s * .16); ctx.lineTo(o.s * .48, o.s * .16);
    ctx.quadraticCurveTo(o.s * .4, o.s * .4, o.s * .28, o.s * .44);
    ctx.lineTo(-o.s * .28, o.s * .44);
    ctx.quadraticCurveTo(-o.s * .4, o.s * .4, -o.s * .48, o.s * .16);
    ctx.closePath(); ctx.fill();
    rect(ctx, -o.s * .48, o.s * .16, o.s * .96, o.s * .07, "#5d3a1a");
  },
  buoy(ctx, o) {
    ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(0, o.s * .36, o.s * .46, o.s * .13, 0, 0, Math.PI * 2); ctx.stroke();
    tri(ctx, -o.s * .34, o.s * .3, o.s * .34, o.s * .3, 0, -o.s * .34, o.c);
    rect(ctx, -o.s * .22, -o.s * .02, o.s * .44, o.s * .14, "#ffffff");
    circle(ctx, 0, -o.s * .42, o.s * .13, "#ffe9a8");
    circle(ctx, 0, -o.s * .42, o.s * .22, "rgba(255,233,168,0.3)");
  },
  crate(ctx, o) {
    rect(ctx, -o.s * .42, -o.s * .36, o.s * .84, o.s * .76, o.c);
    rect(ctx, -o.s * .42, -o.s * .36, o.s * .84, o.s * .14, "rgba(255,255,255,0.18)");
    ctx.strokeStyle = "rgba(60,36,12,0.75)"; ctx.lineWidth = 3;
    ctx.strokeRect(-o.s * .42, -o.s * .36, o.s * .84, o.s * .76);
    line(ctx, -o.s * .42, -o.s * .36, o.s * .42, o.s * .4, "rgba(60,36,12,0.6)", 3);
    line(ctx, o.s * .42, -o.s * .36, -o.s * .42, o.s * .4, "rgba(60,36,12,0.6)", 3);
  },
  barrel(ctx, o) {
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.moveTo(-o.s * .3, -o.s * .42); ctx.quadraticCurveTo(-o.s * .46, 0, -o.s * .3, o.s * .42);
    ctx.lineTo(o.s * .3, o.s * .42); ctx.quadraticCurveTo(o.s * .46, 0, o.s * .3, -o.s * .42);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.beginPath();
    ctx.ellipse(0, -o.s * .42, o.s * .3, o.s * .08, 0, 0, Math.PI * 2); ctx.fill();
    rect(ctx, -o.s * .4, -o.s * .2, o.s * .8, o.s * .09, "#3d2812");
    rect(ctx, -o.s * .4, o.s * .14, o.s * .8, o.s * .09, "#3d2812");
  },
  lamp(ctx, o) {
    rect(ctx, -3, -o.s * .3, 6, o.s * .8, "#2e3a4a");
    rect(ctx, -o.s * .14, o.s * .44, o.s * .28, o.s * .08, "#2e3a4a");
    circle(ctx, 0, -o.s * .42, o.s * .34, "rgba(255,220,130,0.32)");
    circle(ctx, 0, -o.s * .42, o.s * .16, o.c);
    circle(ctx, -o.s * .05, -o.s * .48, o.s * .05, "rgba(255,255,255,0.85)");
    tri(ctx, -o.s * .2, -o.s * .54, o.s * .2, -o.s * .54, 0, -o.s * .72, "#2e3a4a");
  },
  flag(ctx, o) {
    rect(ctx, -2, -o.s * .55, 4.5, o.s * 1.1, "#5d3a1a");
    circle(ctx, 0, -o.s * .58, 4, "#f2c14e");
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.moveTo(2, -o.s * .55);
    ctx.quadraticCurveTo(o.s * .4, -o.s * .66, o.s * .72, -o.s * .48);
    ctx.quadraticCurveTo(o.s * .4, -o.s * .34, 2, -o.s * .26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.beginPath();
    ctx.moveTo(2, -o.s * .55);
    ctx.quadraticCurveTo(o.s * .4, -o.s * .66, o.s * .72, -o.s * .48);
    ctx.quadraticCurveTo(o.s * .4, -o.s * .52, 2, -o.s * .44);
    ctx.closePath(); ctx.fill();
  },
  anchor(ctx, o) {
    ctx.strokeStyle = o.c; ctx.lineWidth = o.s * .1; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(0, -o.s * .36, o.s * .13, 0, Math.PI * 2); ctx.stroke();
    line(ctx, 0, -o.s * .23, 0, o.s * .4, o.c, o.s * .1);
    line(ctx, -o.s * .26, -o.s * .12, o.s * .26, -o.s * .12, o.c, o.s * .09);
    ctx.beginPath(); ctx.arc(0, o.s * .02, o.s * .4, Math.PI * .15, Math.PI * .85); ctx.stroke();
    tri(ctx, -o.s * .46, o.s * .14, -o.s * .28, o.s * .3, -o.s * .24, o.s * .02, o.c);
    tri(ctx, o.s * .46, o.s * .14, o.s * .28, o.s * .3, o.s * .24, o.s * .02, o.c);
  },
  coil(ctx, o) {
    for (let i = 3; i >= 1; i--) {
      ctx.strokeStyle = i % 2 ? o.c : "#a8843f"; ctx.lineWidth = o.s * .11;
      ctx.beginPath(); ctx.ellipse(0, o.s * .18 - i * o.s * .1, o.s * .16 * i, o.s * .09 * i, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = o.c; ctx.lineWidth = o.s * .08; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(o.s * .42, o.s * .14);
    ctx.quadraticCurveTo(o.s * .66, o.s * .3, o.s * .6, o.s * .48); ctx.stroke();
  },
  cat(ctx, o) {
    ctx.strokeStyle = o.c; ctx.lineWidth = o.s * .13; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-o.s * .3, o.s * .3);
    ctx.quadraticCurveTo(-o.s * .62, o.s * .1, -o.s * .5, -o.s * .28); ctx.stroke();
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.ellipse(0, o.s * .18, o.s * .36, o.s * .26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.18)"; ctx.lineWidth = o.s * .07;
    for (const sx of [-.18, -.02, .14]) {
      ctx.beginPath(); ctx.moveTo(sx * o.s, -o.s * .04);
      ctx.quadraticCurveTo((sx + .04) * o.s, o.s * .14, sx * o.s, o.s * .34); ctx.stroke();
    }
    circle(ctx, o.s * .3, -o.s * .14, o.s * .24, o.c);
    tri(ctx, o.s * .14, -o.s * .3, o.s * .2, -o.s * .52, o.s * .32, -o.s * .34, o.c);
    tri(ctx, o.s * .36, -o.s * .34, o.s * .5, -o.s * .5, o.s * .52, -o.s * .26, o.c);
    tri(ctx, o.s * .19, -o.s * .34, o.s * .22, -o.s * .45, o.s * .29, -o.s * .35, "#f2a8c4");
    circle(ctx, o.s * .38, -o.s * .16, o.s * .045, "#22222a");
    circle(ctx, o.s * .5, -o.s * .06, o.s * .035, "#e86a8a");
    rect(ctx, -o.s * .3, o.s * .38, o.s * .14, o.s * .16, o.c);
    rect(ctx, o.s * .16, o.s * .38, o.s * .14, o.s * .16, o.c);
  },
  sign(ctx, o) {
    rect(ctx, -3.5, 0, 7, o.s * .55, "#5d3a1a");
    const w = Math.max(o.s * 1.15, (o.text || "").length * o.s * .21);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath(); ctx.roundRect(-w / 2 + 3, -o.s * .52 + 4, w, o.s * .56, 6); ctx.fill();
    ctx.fillStyle = o.c;
    ctx.beginPath(); ctx.roundRect(-w / 2, -o.s * .52, w, o.s * .56, 6); ctx.fill();
    ctx.strokeStyle = "rgba(255,240,200,0.85)"; ctx.lineWidth = 2.5; ctx.stroke();
    circle(ctx, -w / 2 + 7, -o.s * .24, 2.4, "#f2c14e");
    circle(ctx, w / 2 - 7, -o.s * .24, 2.4, "#f2c14e");
    ctx.fillStyle = "#fff3d6"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `bold ${Math.round(o.s * .34)}px Georgia, serif`;
    ctx.fillText(o.text || "", 0, -o.s * .23);
  },
  lantern(ctx, o) {
    line(ctx, 0, -o.s * .72, 0, -o.s * .42, "rgba(20,20,30,0.7)", 2.5);
    circle(ctx, 0, 0, o.s * .5, "rgba(255,220,130,0.26)");
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.ellipse(0, 0, o.s * .34, o.s * .42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.28)"; ctx.beginPath();
    ctx.ellipse(-o.s * .12, -o.s * .14, o.s * .1, o.s * .2, -.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.28)"; ctx.lineWidth = 2;
    for (const f of [-.6, -.3, 0, .3, .6]) {
      ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(f) * o.s * .55 + 2, o.s * .42, 0, 0, Math.PI * 2); ctx.stroke();
    }
    rect(ctx, -o.s * .16, -o.s * .5, o.s * .32, o.s * .1, "#7a4d12");
    rect(ctx, -o.s * .16, o.s * .4, o.s * .32, o.s * .1, "#7a4d12");
    line(ctx, 0, o.s * .5, 0, o.s * .72, "#e8b64c", 3);
  },
  stall(ctx, o) {
    rect(ctx, -o.s * .44, -o.s * .02, o.s * .88, o.s * .5, "#7a4a2e");
    rect(ctx, -o.s * .44, -o.s * .02, o.s * .88, o.s * .12, "#5d3a1a");
    for (let i = 0; i < 4; i++)
      rect(ctx, -o.s * .4 + i * o.s * .21, o.s * .16, o.s * .15, o.s * .26, "rgba(0,0,0,0.16)");
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? o.c : (o.c2 || "#f2e3c6");
      ctx.beginPath();
      const x0 = -o.s * .54 + i * o.s * .18;
      ctx.moveTo(x0, -o.s * .14); ctx.lineTo(x0 + o.s * .18, -o.s * .14);
      ctx.lineTo(x0 + o.s * .13, -o.s * .46); ctx.lineTo(x0 + o.s * .05, -o.s * .46);
      ctx.closePath(); ctx.fill();
      circle(ctx, x0 + o.s * .09, -o.s * .14, o.s * .045, i % 2 ? o.c : (o.c2 || "#f2e3c6"));
    }
    const goods = ["#e84c3d", "#f2a03d", "#7ee787", "#e86aa8", "#f2d03d"];
    for (let i = 0; i < 5; i++) {
      circle(ctx, -o.s * .32 + i * o.s * .16, -o.s * .08, o.s * .065, goods[i]);
      circle(ctx, -o.s * .345 + i * o.s * .16, -o.s * .105, o.s * .02, "rgba(255,255,255,0.7)");
    }
    rect(ctx, -o.s * .5, -o.s * .14, 5, o.s * .62, "#5d3a1a");
    rect(ctx, o.s * .5 - 5, -o.s * .14, 5, o.s * .62, "#5d3a1a");
    // bunting under the awning
    for (let i = 0; i < 6; i++) {
      const bx = -o.s * .45 + i * o.s * .18;
      tri(ctx, bx, o.s * .12, bx + o.s * .13, o.s * .12, bx + o.s * .065, o.s * .24, goods[i % 5]);
    }
  },
  pine(ctx, o) {
    rect(ctx, -o.s * .05, o.s * .26, o.s * .1, o.s * .26, "#5d3a1a");
    for (let i = 0; i < 3; i++) {
      const w = o.s * (.46 - i * .11), y = o.s * (.34 - i * .3);
      tri(ctx, -w, y, w, y, 0, y - o.s * .44, o.c);
      tri(ctx, 0, y - o.s * .44, w, y, w * .3, y, "rgba(0,0,0,0.16)");
    }
    circle(ctx, -o.s * .12, o.s * .1, o.s * .04, "#e84c3d");
    circle(ctx, o.s * .16, -o.s * .16, o.s * .04, "#f2c14e");
  },
  tree(ctx, o) {
    rect(ctx, -o.s * .05, o.s * .08, o.s * .1, o.s * .44, "#5d3a1a");
    circle(ctx, -o.s * .26, -o.s * .08, o.s * .3, o.c);
    circle(ctx, o.s * .26, -o.s * .08, o.s * .3, shade(o.c, 0.88));
    circle(ctx, 0, -o.s * .34, o.s * .36, o.c);
    circle(ctx, -o.s * .12, -o.s * .42, o.s * .14, "rgba(255,255,255,0.18)");
    circle(ctx, -o.s * .14, -o.s * .2, o.s * .05, "#e84c3d");
    circle(ctx, o.s * .18, -o.s * .3, o.s * .05, "#e84c3d");
    circle(ctx, o.s * .05, -o.s * .02, o.s * .05, "#f2a03d");
    circle(ctx, -o.s * .3, o.s * .04, o.s * .045, "#f2a03d");
  },
  blossom(ctx, o) {
    ctx.strokeStyle = "#4a2e3a"; ctx.lineWidth = o.s * .07; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, o.s * .5);
    ctx.quadraticCurveTo(o.s * .06, o.s * .1, -o.s * .2, -o.s * .18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(o.s * .02, o.s * .16);
    ctx.quadraticCurveTo(o.s * .3, -o.s * .02, o.s * .4, -o.s * .26); ctx.stroke();
    const puffs = [[-.3, -.3, .3], [.05, -.44, .36], [.38, -.34, .3], [-.05, -.14, .32], [.3, -.08, .26]];
    for (const [px, py, pr] of puffs) circle(ctx, px * o.s, py * o.s, pr * o.s, o.c);
    for (const [px, py] of [[-.36, -.38], [.12, -.52], [.44, -.42]])
      circle(ctx, px * o.s, py * o.s, o.s * .09, "rgba(255,255,255,0.55)");
    for (const [px, py] of [[-.42, .18], [.18, .3], [.48, .12], [-.12, .42], [.34, .44]])
      circle(ctx, px * o.s, py * o.s, o.s * .045, o.c);
  },
  palm(ctx, o) {
    ctx.strokeStyle = "#8a6a3f"; ctx.lineWidth = o.s * .09; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, o.s * .5);
    ctx.quadraticCurveTo(o.s * .12, 0, o.s * .3, -o.s * .38); ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.2)"; ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      const ty = o.s * (.36 - i * .2);
      line(ctx, o.s * (.02 + i * .055), ty, o.s * (.14 + i * .055), ty - o.s * .04, "rgba(0,0,0,0.2)", 2.4);
    }
    ctx.strokeStyle = o.c; ctx.lineWidth = o.s * .07;
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (0.08 + i * 0.17);
      ctx.beginPath(); ctx.moveTo(o.s * .3, -o.s * .38);
      ctx.quadraticCurveTo(o.s * .3 + Math.cos(a) * o.s * .34, -o.s * .38 - Math.sin(a) * o.s * .3,
        o.s * .3 + Math.cos(a) * o.s * .52, -o.s * .38 - Math.sin(a) * o.s * .3 + o.s * .2);
      ctx.stroke();
    }
    circle(ctx, o.s * .24, -o.s * .3, o.s * .07, "#7a4a2e");
    circle(ctx, o.s * .38, -o.s * .3, o.s * .07, "#7a4a2e");
  },
  tent(ctx, o) {
    tri(ctx, -o.s * .52, o.s * .42, o.s * .52, o.s * .42, 0, -o.s * .48, o.c);
    tri(ctx, 0, -o.s * .48, o.s * .52, o.s * .42, o.s * .18, o.s * .42, "rgba(0,0,0,0.16)");
    tri(ctx, -o.s * .18, o.s * .42, o.s * .18, o.s * .42, 0, -o.s * .06, "#3d2812");
    tri(ctx, -o.s * .18, o.s * .42, 0, -o.s * .06, -o.s * .05, o.s * .42, "rgba(255,233,168,0.35)");
    line(ctx, 0, -o.s * .48, 0, -o.s * .62, "#5d3a1a", 3.5);
    tri(ctx, 0, -o.s * .62, o.s * .24, -o.s * .55, 0, -o.s * .47, "#f2c14e");
    line(ctx, -o.s * .52, o.s * .42, -o.s * .66, o.s * .52, "#8a6a3f", 2.4);
    line(ctx, o.s * .52, o.s * .42, o.s * .66, o.s * .52, "#8a6a3f", 2.4);
  },
  fish(ctx, o) {
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.ellipse(0, 0, o.s * .42, o.s * .24, 0, 0, Math.PI * 2); ctx.fill();
    tri(ctx, -o.s * .36, 0, -o.s * .62, -o.s * .26, -o.s * .62, o.s * .26, shade(o.c, 0.82));
    tri(ctx, -o.s * .05, -o.s * .2, o.s * .14, -o.s * .2, o.s * .03, -o.s * .38, shade(o.c, 0.82));
    circle(ctx, o.s * .24, -o.s * .05, o.s * .055, "#16324e");
    ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(o.s * .05, 0, o.s * .2, -1.1, 1.1); ctx.stroke();
    ctx.beginPath(); ctx.arc(-o.s * .14, 0, o.s * .17, -1.1, 1.1); ctx.stroke();
    circle(ctx, o.s * .52, -o.s * .3, o.s * .05, "rgba(255,255,255,0.7)");
    circle(ctx, o.s * .62, -o.s * .44, o.s * .035, "rgba(255,255,255,0.55)");
  },
  ferris(ctx, o) {
    line(ctx, 0, 0, -o.s * .34, o.s * .56, "#3d2a5a", 7);
    line(ctx, 0, 0, o.s * .34, o.s * .56, "#3d2a5a", 7);
    line(ctx, -o.s * .2, o.s * .34, o.s * .2, o.s * .34, "#3d2a5a", 5);
    ctx.strokeStyle = o.c; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, o.s * .48, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2.4; ctx.strokeStyle = "rgba(242,193,78,0.55)";
    ctx.beginPath(); ctx.arc(0, 0, o.s * .4, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + .4;
      const gx = Math.cos(a) * o.s * .48, gy = Math.sin(a) * o.s * .48;
      line(ctx, 0, 0, gx, gy, o.c, 3);
      circle(ctx, gx, gy, 4.5, "#ffe9a8");
      rect(ctx, gx - o.s * .075, gy, o.s * .15, o.s * .13, i % 2 ? o.c2 : "#3fb8c9");
      rect(ctx, gx - o.s * .045, gy + o.s * .03, o.s * .09, o.s * .06, "rgba(255,255,255,0.65)");
      tri(ctx, gx - o.s * .09, gy, gx + o.s * .09, gy, gx, gy - o.s * .07, "#f2e3c6");
    }
    circle(ctx, 0, 0, o.s * .07, "#f2e3c6");
    circle(ctx, 0, 0, o.s * .035, "#b8543f");
  },
  balloon(ctx, o) {
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.ellipse(0, -o.s * .18, o.s * .34, o.s * .42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.45)"; ctx.beginPath();
    ctx.ellipse(-o.s * .12, -o.s * .34, o.s * .1, o.s * .2, -.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.16)"; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(0, -o.s * .18, o.s * .16, o.s * .42, 0, 0, Math.PI * 2); ctx.stroke();
    line(ctx, -o.s * .1, o.s * .22, 0, o.s * .52, "#5d3a1a", 2);
    line(ctx, o.s * .1, o.s * .22, 0, o.s * .52, "#5d3a1a", 2);
  },
  bridge(ctx, o) {
    ctx.strokeStyle = o.c; ctx.lineWidth = o.s * .045; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(0, o.s * .34, o.s * .46, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const x = -o.s * .44 + i * o.s * .088;
      const y = o.s * .34 - Math.sqrt(Math.max(0, (o.s * .46) ** 2 - x * x));
      line(ctx, x, y, x, y - o.s * .075, o.c, 4);
      if (i % 2 === 0) circle(ctx, x, y - o.s * .09, 4.2, "#ffe9a8");
    }
    ctx.beginPath(); ctx.arc(0, o.s * .34 - o.s * .075, o.s * .46, Math.PI * 1.1, Math.PI * 1.9);
    ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.22)"; ctx.lineWidth = o.s * .03;
    ctx.beginPath(); ctx.arc(0, o.s * .4, o.s * .42, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  },
  snowman(ctx, o) {
    circle(ctx, 0, o.s * .26, o.s * .3, o.c);
    circle(ctx, 0, -o.s * .14, o.s * .21, o.c);
    ctx.strokeStyle = "rgba(140,170,200,0.7)"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, o.s * .26, o.s * .3, 0.3, 2.2); ctx.stroke();
    rect(ctx, -o.s * .2, -o.s * .34, o.s * .4, o.s * .07, "#2e3a4a");
    rect(ctx, -o.s * .13, -o.s * .56, o.s * .26, o.s * .24, "#2e3a4a");
    rect(ctx, -o.s * .13, -o.s * .4, o.s * .26, o.s * .07, o.c2 || "#e84c3d");
    rect(ctx, -o.s * .19, -o.s * .02, o.s * .38, o.s * .11, o.c2 || "#e84c3d");
    rect(ctx, o.s * .08, o.s * .06, o.s * .11, o.s * .26, o.c2 || "#e84c3d");
    tri(ctx, 0, -o.s * .15, o.s * .3, -o.s * .1, 0, -o.s * .08, "#f28c3d");
    circle(ctx, -o.s * .07, -o.s * .2, o.s * .03, "#22222a");
    circle(ctx, o.s * .07, -o.s * .2, o.s * .03, "#22222a");
    circle(ctx, 0, o.s * .2, o.s * .035, "#2e3a4a");
    circle(ctx, 0, o.s * .34, o.s * .035, "#2e3a4a");
    line(ctx, -o.s * .24, o.s * .14, -o.s * .52, -o.s * .06, "#7a4a2e", 4);
    line(ctx, o.s * .24, o.s * .14, o.s * .52, -o.s * .12, "#7a4a2e", 4);
  },
  gift(ctx, o) {
    rect(ctx, -o.s * .36, -o.s * .18, o.s * .72, o.s * .56, o.c);
    rect(ctx, o.s * .14, -o.s * .18, o.s * .22, o.s * .56, "rgba(0,0,0,0.14)");
    rect(ctx, -o.s * .42, -o.s * .34, o.s * .84, o.s * .18, shade(o.c, 1.12));
    rect(ctx, -o.s * .07, -o.s * .34, o.s * .14, o.s * .72, "#f2c14e");
    circle(ctx, -o.s * .13, -o.s * .44, o.s * .11, "#f2c14e");
    circle(ctx, o.s * .13, -o.s * .44, o.s * .11, "#f2c14e");
  },
  camel(ctx, o) {
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.ellipse(0, -o.s * .05, o.s * .42, o.s * .24, 0, 0, Math.PI * 2); ctx.fill();
    circle(ctx, -o.s * .14, -o.s * .3, o.s * .17, o.c);
    circle(ctx, o.s * .14, -o.s * .3, o.s * .15, shade(o.c, 0.94));
    ctx.strokeStyle = o.c; ctx.lineWidth = o.s * .14; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(o.s * .36, -o.s * .14);
    ctx.quadraticCurveTo(o.s * .56, -o.s * .34, o.s * .52, -o.s * .52); ctx.stroke();
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.ellipse(o.s * .58, -o.s * .54, o.s * .16, o.s * .1, .3, 0, Math.PI * 2); ctx.fill();
    circle(ctx, o.s * .52, -o.s * .58, o.s * .03, "#3d2812");
    tri(ctx, o.s * .44, -o.s * .62, o.s * .5, -o.s * .62, o.s * .46, -o.s * .72, o.c);
    for (const lx of [-.3, -.16, .2, .34]) rect(ctx, lx * o.s - 3, o.s * .1, 6.5, o.s * .42, o.c);
    rect(ctx, -o.s * .2, -o.s * .44, o.s * .4, o.s * .12, "#b8543f");
    rect(ctx, -o.s * .2, -o.s * .36, o.s * .4, o.s * .05, "#f2c14e");
    ctx.strokeStyle = shade(o.c, 0.8); ctx.lineWidth = o.s * .07;
    ctx.beginPath(); ctx.moveTo(-o.s * .42, -o.s * .12);
    ctx.quadraticCurveTo(-o.s * .54, o.s * .14, -o.s * .48, o.s * .36); ctx.stroke();
  },
  cactus(ctx, o) {
    ctx.strokeStyle = o.c; ctx.lineCap = "round";
    line(ctx, 0, o.s * .46, 0, -o.s * .44, o.c, o.s * .3);
    ctx.lineWidth = o.s * .18;
    ctx.beginPath(); ctx.moveTo(0, -o.s * .05);
    ctx.quadraticCurveTo(-o.s * .42, -o.s * .05, -o.s * .42, -o.s * .36); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, o.s * .12);
    ctx.quadraticCurveTo(o.s * .42, o.s * .12, o.s * .42, -o.s * .2); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2.2;
    for (const [px, py] of [[-.08, -.3], [.08, -.08], [-.08, .16], [.08, .34], [-.42, -.28], [.42, -.12]])
      line(ctx, px * o.s, py * o.s, px * o.s + 4, py * o.s - 5, "rgba(255,255,255,0.5)", 2.2);
    circle(ctx, 0, -o.s * .52, o.s * .09, "#e86aa8");
    circle(ctx, 0, -o.s * .52, o.s * .04, "#f2d03d");
  },
  umbrella(ctx, o) {
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.arc(0, 0, o.s * .52, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(0, -o.s * .5);
      ctx.arc(0, 0, o.s * .52, Math.PI + i * Math.PI / 3, Math.PI + (i + .5) * Math.PI / 3);
      ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i <= 4; i++) {
      const a = Math.PI + i * Math.PI / 4;
      circle(ctx, Math.cos(a) * o.s * .52, Math.sin(a) * o.s * .52, 3.4, shade(o.c, 0.8));
    }
    ctx.strokeStyle = "#3d2812"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, -o.s * .52); ctx.lineTo(0, o.s * .42);
    ctx.quadraticCurveTo(0, o.s * .58, o.s * .16, o.s * .54); ctx.stroke();
    ctx.strokeStyle = "rgba(120,160,200,0.8)"; ctx.lineWidth = 2.4;
    for (const rx of [-.44, -.2, .3]) {
      ctx.beginPath(); ctx.moveTo(rx * o.s, o.s * .06);
      ctx.lineTo(rx * o.s - 3, o.s * .3); ctx.stroke();
    }
  },
  tram(ctx, o) {
    line(ctx, -o.s * .5, -o.s * .44, o.s * .5, -o.s * .44, "#2e3a4a", 3);
    line(ctx, 0, -o.s * .44, -o.s * .12, -o.s * .3, "#2e3a4a", 3);
    line(ctx, 0, -o.s * .44, o.s * .12, -o.s * .3, "#2e3a4a", 3);
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.roundRect(-o.s * .46, -o.s * .3, o.s * .92, o.s * .52, o.s * .07); ctx.fill();
    rect(ctx, -o.s * .46, -o.s * .3, o.s * .92, o.s * .07, "rgba(255,255,255,0.3)");
    rect(ctx, -o.s * .46, o.s * .06, o.s * .92, o.s * .1, o.c2 || "#b8543f");
    for (let i = 0; i < 4; i++) {
      rect(ctx, -o.s * .4 + i * o.s * .22, -o.s * .22, o.s * .16, o.s * .22, "#d8ecf7");
      tri(ctx, -o.s * .4 + i * o.s * .22, 0, -o.s * .31 + i * o.s * .22, -o.s * .22,
        -o.s * .26 + i * o.s * .22, -o.s * .22, "rgba(255,255,255,0.65)");
    }
    circle(ctx, -o.s * .3, o.s * .3, o.s * .09, "#2e3a4a");
    circle(ctx, o.s * .3, o.s * .3, o.s * .09, "#2e3a4a");
    circle(ctx, -o.s * .3, o.s * .3, o.s * .04, "#8a9ab0");
    circle(ctx, o.s * .3, o.s * .3, o.s * .04, "#8a9ab0");
    circle(ctx, o.s * .42, -o.s * .02, o.s * .045, "#ffe9a8");
    line(ctx, -o.s * .52, o.s * .4, o.s * .52, o.s * .4, "#2e3a4a", 4);
  },
  bench(ctx, o) {
    rect(ctx, -o.s * .48, -o.s * .3, o.s * .96, o.s * .11, o.c);
    rect(ctx, -o.s * .48, -o.s * .12, o.s * .96, o.s * .11, shade(o.c, 0.92));
    rect(ctx, -o.s * .48, o.s * .08, o.s * .96, o.s * .12, o.c);
    rect(ctx, -o.s * .48, -o.s * .3, o.s * .96, o.s * .035, "rgba(255,255,255,0.25)");
    rect(ctx, -o.s * .42, o.s * .2, o.s * .09, o.s * .3, "#3d2812");
    rect(ctx, o.s * .33, o.s * .2, o.s * .09, o.s * .3, "#3d2812");
    rect(ctx, -o.s * .42, -o.s * .3, o.s * .07, o.s * .4, "#3d2812");
    rect(ctx, o.s * .35, -o.s * .3, o.s * .07, o.s * .4, "#3d2812");
  },
  windmill(ctx, o) {
    tri(ctx, -o.s * .3, o.s * .52, o.s * .3, o.s * .52, o.s * .16, -o.s * .3, o.c);
    tri(ctx, -o.s * .3, o.s * .52, -o.s * .16, -o.s * .3, o.s * .16, -o.s * .3, o.c);
    tri(ctx, o.s * .02, o.s * .52, o.s * .3, o.s * .52, o.s * .16, -o.s * .3, "rgba(0,0,0,0.13)");
    tri(ctx, -o.s * .22, -o.s * .3, o.s * .22, -o.s * .3, 0, -o.s * .5, o.c2 || "#b8543f");
    rect(ctx, -o.s * .09, o.s * .22, o.s * .18, o.s * .3, "#5d3a1a");
    rect(ctx, -o.s * .07, -o.s * .08, o.s * .14, o.s * .14, "#ffe9a8");
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + .6;
      ctx.save(); ctx.translate(0, -o.s * .34); ctx.rotate(a);
      rect(ctx, -o.s * .05, -o.s * .52, o.s * .1, o.s * .5, "#f7ead0");
      ctx.strokeStyle = "#8a6a3f"; ctx.lineWidth = 2.5;
      ctx.strokeRect(-o.s * .05, -o.s * .52, o.s * .1, o.s * .5);
      line(ctx, -o.s * .05, -o.s * .36, o.s * .05, -o.s * .36, "#8a6a3f", 2);
      line(ctx, -o.s * .05, -o.s * .2, o.s * .05, -o.s * .2, "#8a6a3f", 2);
      ctx.restore();
    }
    circle(ctx, 0, -o.s * .34, o.s * .06, "#5d3a1a");
  },
  vine(ctx, o) {
    rect(ctx, -3, -o.s * .34, 6, o.s * .8, "#5d3a1a");
    rect(ctx, -o.s * .48, -o.s * .3, o.s * .96, 5, "#5d3a1a");
    line(ctx, -o.s * .48, -o.s * .3, -o.s * .48, o.s * .4, "#5d3a1a", 4);
    line(ctx, o.s * .48, -o.s * .3, o.s * .48, o.s * .4, "#5d3a1a", 4);
    const rnd = seeded(555);
    for (let i = 0; i < 18; i++) {
      const x = (rnd() - .5) * o.s * .95, y = -o.s * .28 + rnd() * o.s * .5;
      circle(ctx, x, y, o.s * .11, i % 3 ? o.c : "#4a9e55");
    }
    for (const gx of [-.3, .05, .34]) {
      circle(ctx, gx * o.s, o.s * .16, o.s * .07, "#6a3a8e");
      circle(ctx, gx * o.s + o.s * .07, o.s * .24, o.s * .06, "#7a4a9e");
      circle(ctx, gx * o.s - o.s * .07, o.s * .24, o.s * .06, "#5a2e7e");
      circle(ctx, gx * o.s - o.s * .02, o.s * .13, o.s * .02, "rgba(255,255,255,0.7)");
    }
  },
  plant(ctx, o) {
    tri(ctx, -o.s * .3, o.s * .1, o.s * .3, o.s * .1, o.s * .22, o.s * .5, "#b8543f");
    tri(ctx, -o.s * .3, o.s * .1, -o.s * .22, o.s * .5, o.s * .22, o.s * .5, "#b8543f");
    tri(ctx, o.s * .05, o.s * .1, o.s * .3, o.s * .1, o.s * .22, o.s * .5, "rgba(0,0,0,0.15)");
    rect(ctx, -o.s * .34, o.s * .02, o.s * .68, o.s * .12, "#9e4634");
    ctx.strokeStyle = "#357a3a"; ctx.lineWidth = 4; ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * .42;
      ctx.beginPath(); ctx.moveTo(0, o.s * .05);
      ctx.quadraticCurveTo(Math.cos(a) * o.s * .3, o.s * .05 + Math.sin(a) * o.s * .3,
        Math.cos(a) * o.s * .46, o.s * .05 + Math.sin(a) * o.s * .5);
      ctx.stroke();
      circle(ctx, Math.cos(a) * o.s * .46, o.s * .05 + Math.sin(a) * o.s * .5, o.s * .11, o.c);
      circle(ctx, Math.cos(a) * o.s * .46, o.s * .05 + Math.sin(a) * o.s * .5, o.s * .045, "#f2d03d");
    }
  },
  bottle(ctx, o) {
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.roundRect(-o.s * .24, -o.s * .08, o.s * .48, o.s * .56, o.s * .1); ctx.fill();
    rect(ctx, -o.s * .1, -o.s * .46, o.s * .2, o.s * .4, o.c);
    rect(ctx, -o.s * .12, -o.s * .54, o.s * .24, o.s * .1, "#c9a35f");
    rect(ctx, -o.s * .24, o.s * .1, o.s * .48, o.s * .2, "#f7ead0");
    rect(ctx, -o.s * .17, -o.s * .02, o.s * .09, o.s * .42, "rgba(255,255,255,0.4)");
  },
  owl(ctx, o) {
    ctx.fillStyle = o.c; ctx.beginPath();
    ctx.ellipse(0, o.s * .08, o.s * .34, o.s * .42, 0, 0, Math.PI * 2); ctx.fill();
    tri(ctx, -o.s * .3, -o.s * .3, -o.s * .12, -o.s * .3, -o.s * .34, -o.s * .52, o.c);
    tri(ctx, o.s * .3, -o.s * .3, o.s * .12, -o.s * .3, o.s * .34, -o.s * .52, o.c);
    ctx.fillStyle = shade(o.c, 0.82);
    ctx.beginPath(); ctx.ellipse(-o.s * .3, o.s * .16, o.s * .11, o.s * .28, .25, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(o.s * .3, o.s * .16, o.s * .11, o.s * .28, -.25, 0, Math.PI * 2); ctx.fill();
    circle(ctx, -o.s * .14, -o.s * .14, o.s * .15, "#f7ead0");
    circle(ctx, o.s * .14, -o.s * .14, o.s * .15, "#f7ead0");
    circle(ctx, -o.s * .14, -o.s * .14, o.s * .065, "#22222a");
    circle(ctx, o.s * .14, -o.s * .14, o.s * .065, "#22222a");
    circle(ctx, -o.s * .12, -o.s * .17, o.s * .02, "#ffffff");
    circle(ctx, o.s * .16, -o.s * .17, o.s * .02, "#ffffff");
    tri(ctx, -o.s * .06, o.s * .02, o.s * .06, o.s * .02, 0, o.s * .14, "#f2a03d");
    ctx.fillStyle = "rgba(247,234,208,0.75)"; ctx.beginPath();
    ctx.ellipse(0, o.s * .28, o.s * .2, o.s * .24, 0, 0, Math.PI * 2); ctx.fill();
    line(ctx, -o.s * .12, o.s * .5, -o.s * .12, o.s * .58, "#f2a03d", 3.4);
    line(ctx, o.s * .12, o.s * .5, o.s * .12, o.s * .58, "#f2a03d", 3.4);
  },
};

export function drawObject(ctx, obj) {
  const painter = PAINTERS[obj.k];
  if (!painter) return;
  ctx.save();
  ctx.translate(obj.x, obj.y);
  if (obj.flip) ctx.scale(-1, 1);
  if (obj.y > 250 && obj.k !== "bridge") {
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.beginPath();
    ctx.ellipse(0, obj.s * .52, obj.s * .42, obj.s * .09, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  painter(ctx, obj);
  ctx.restore();
}

// Paint one full panel: backdrop, objects back-to-front, soft vignette.
export function drawScene(ctx, scene, objects) {
  ctx.clearRect(0, 0, PANEL_W, PANEL_H);
  drawBackdrop(ctx, scene);
  const sorted = [...objects].sort((a, b) => a.y - b.y);
  for (const obj of sorted) drawObject(ctx, obj);
  const vig = ctx.createRadialGradient(
    PANEL_W / 2, PANEL_H / 2, PANEL_H * 0.42,
    PANEL_W / 2, PANEL_H / 2, PANEL_W * 0.72);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(10,16,30,0.2)");
  ctx.fillStyle = vig; ctx.fillRect(0, 0, PANEL_W, PANEL_H);
}

// Bright ring marking a found difference; drawn on BOTH panels.
export function drawFoundRing(ctx, zone, pulse = 0) {
  const r = zone.r + pulse * 4;
  ctx.save();
  ctx.strokeStyle = "rgba(20,60,20,0.85)"; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(zone.x, zone.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#7ee787"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(zone.x, zone.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#7ee787";
  ctx.beginPath(); ctx.arc(zone.x + r * .72, zone.y - r * .72, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#123d16"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(zone.x + r * .72 - 5, zone.y - r * .72);
  ctx.lineTo(zone.x + r * .72 - 1, zone.y - r * .72 + 4.5);
  ctx.lineTo(zone.x + r * .72 + 6, zone.y - r * .72 - 4.5);
  ctx.stroke();
  ctx.restore();
}

// Pulsing hint ring, deliberately roomy so it points near, not on, the answer.
export function drawHintRing(ctx, zone, t) {
  const r = zone.r + 26 + Math.sin(t / 160) * 9;
  ctx.save();
  ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 5; ctx.setLineDash([12, 9]);
  ctx.beginPath(); ctx.arc(zone.x, zone.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// Red X flash where a miss click landed.
export function drawMissMark(ctx, x, y, age) {
  const s = 15 + age * 14;
  ctx.save(); ctx.globalAlpha = Math.max(0, 1 - age);
  ctx.strokeStyle = "#ff5a4a"; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s);
  ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s);
  ctx.stroke(); ctx.restore();
}

// Keyboard crosshair.
export function drawCrosshair(ctx, x, y) {
  ctx.save(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.6;
  ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = 4;
  ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.stroke();
  line(ctx, x - 26, y, x - 9, y, "#ffffff", 2.6);
  line(ctx, x + 9, y, x + 26, y, "#ffffff", 2.6);
  line(ctx, x, y - 26, x, y - 9, "#ffffff", 2.6);
  line(ctx, x, y + 9, x, y + 26, "#ffffff", 2.6);
  ctx.restore();
}

// Old Bram's portrait for the header: beard, cap, pipe, kind eyes.
export function drawKeeperFace(ctx, size) {
  const c = size / 2;
  circle(ctx, c, c, c - 2, "#274b73");
  circle(ctx, c, c + 2, size * .3, "#e8b88a");
  ctx.fillStyle = "#e8e3d8"; ctx.beginPath();
  ctx.ellipse(c, c + size * .3, size * .26, size * .24, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = "#2e4a6e"; ctx.beginPath();
  ctx.arc(c, c - size * .12, size * .32, Math.PI, 0); ctx.closePath(); ctx.fill();
  rect(ctx, c - size * .36, c - size * .16, size * .72, size * .08, "#1d3350");
  circle(ctx, c - size * .12, c - size * .02, size * .04, "#22222a");
  circle(ctx, c + size * .12, c - size * .02, size * .04, "#22222a");
  line(ctx, c - size * .2, c - size * .1, c - size * .05, c - size * .12, "#e8e3d8", size * .06);
  line(ctx, c + size * .05, c - size * .12, c + size * .2, c - size * .1, "#e8e3d8", size * .06);
  circle(ctx, c, c + size * .1, size * .055, "#d89a6a");
  line(ctx, c + size * .14, c + size * .22, c + size * .34, c + size * .3, "#7a4a2e", size * .07);
  circle(ctx, c + size * .36, c + size * .28, size * .07, "#5d3a1a");
  circle(ctx, c + size * .38, c + size * .16, size * .045, "rgba(255,255,255,0.6)");
}
