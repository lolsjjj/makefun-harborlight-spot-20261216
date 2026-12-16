// differences.js — builds the twin panel from a scene's 7 declared
// mutations and computes the hit zone of every difference.
// Mutation types: missing, color, moved, added, size, flip, count, sign.

function zoneFor(obj, extra = 14) {
  return {
    x: obj.x, y: obj.y,
    r: Math.max(30, Math.min(58, obj.s * 0.52 + extra)),
  };
}

// Returns { twinObjects, zones } where zones[i] matches scene.diffs[i]
// and carries the label Bram uses when the player finds it.
export function buildTwin(scene) {
  const twin = scene.objects.map((o) => ({ ...o }));
  const byId = (id) => twin.find((o) => o.id === id);
  const zones = [];

  for (const diff of scene.diffs) {
    if (diff.t === "added") {
      twin.push({ ...diff.obj });
      zones.push({ ...zoneFor(diff.obj), label: diff.label, type: diff.t });
      continue;
    }
    const target = byId(diff.id);
    if (!target) throw new Error(`scene "${scene.name}": no object id "${diff.id}"`);
    const before = { ...target };

    if (diff.t === "missing") {
      twin.splice(twin.indexOf(target), 1);
      zones.push({ ...zoneFor(before), label: diff.label, type: diff.t });
    } else if (diff.t === "color") {
      if (diff.c) target.c = diff.c;
      if (diff.c2) target.c2 = diff.c2;
      zones.push({ ...zoneFor(target), label: diff.label, type: diff.t });
    } else if (diff.t === "moved") {
      target.x += diff.dx; target.y += diff.dy;
      const mid = { x: (before.x + target.x) / 2, y: (before.y + target.y) / 2 };
      const span = Math.hypot(diff.dx, diff.dy) / 2;
      zones.push({
        x: mid.x, y: mid.y,
        r: Math.max(36, Math.min(72, span + target.s * 0.4)),
        label: diff.label, type: diff.t,
        also: [{ x: before.x, y: before.y }, { x: target.x, y: target.y }],
      });
    } else if (diff.t === "size") {
      target.s = Math.round(target.s * diff.f);
      zones.push({ ...zoneFor(before), label: diff.label, type: diff.t });
    } else if (diff.t === "flip") {
      target.flip = !target.flip;
      zones.push({ ...zoneFor(target), label: diff.label, type: diff.t });
    } else if (diff.t === "count") {
      target.n = diff.n;
      zones.push({ ...zoneFor(target, 26), label: diff.label, type: diff.t });
    } else if (diff.t === "sign") {
      target.text = diff.text;
      zones.push({ ...zoneFor(target, 22), label: diff.label, type: diff.t });
    } else {
      throw new Error(`unknown mutation type "${diff.t}"`);
    }
  }
  return { twinObjects: twin, zones };
}

// Which unfound zone (if any) contains a click at panel coords x,y?
// Moved differences also accept clicks on either the old or new spot.
export function zoneAt(zones, found, x, y) {
  let best = -1, bestDist = Infinity;
  zones.forEach((zone, i) => {
    if (found.has(i)) return;
    const spots = [{ x: zone.x, y: zone.y }, ...(zone.also || [])];
    for (const spot of spots) {
      const d = Math.hypot(x - spot.x, y - spot.y);
      if (d <= zone.r && d < bestDist) { best = i; bestDist = d; }
    }
  });
  return best;
}

// Sanity report used by the self-test: counts per mutation type.
export function mutationCensus(scenes) {
  const census = {};
  for (const scene of scenes)
    for (const diff of scene.diffs)
      census[diff.t] = (census[diff.t] || 0) + 1;
  return census;
}
