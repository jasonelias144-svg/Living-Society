/* Layer 2: Pure Page-Level Rule Bricks (Functional Reducer Pattern) — v2.3
 * CC0-1.0 · Zero dependencies · Zero DOM access
 * Small local browser rules inspired by MycoNet, Glion, and NeuroMod —
 * not the research models. Every rule is a pure function:
 *   (state, event) => { patch, directive, packet }
 */
import { clamp, createBaselineState, decodeSpore, VOICE_COUNT } from "./spore-store.js";

// Pole coordinates for the 9 midpoint voices (I..IX): -1 stone/method, +1 garden/world
export const VOICE_POLES = [
  0.80,  // I.   Open Jam
  0.90,  // II.  Open Worlds
 -0.60,  // III. Glion
 -0.45,  // IV.  NeuroMod
 -0.35,  // V.   Brain
 -0.15,  // VI.  Mycelia
  0.65,  // VII. Melopoetics
 -0.80,  // VIII.Open Inquiry
 -0.95   // IX.  Opposites, Rev. 20
];

export const VOICE_LINKS = [
  [1, 6],    // I -> II, VII
  [0, 2, 5], // II -> I, III, VI
  [1, 3, 5], // III -> II, IV, VI
  [2, 4, 7], // IV -> III, V, VIII
  [3, 5],    // V -> IV, VI
  [1, 2, 8], // VI -> II, III, IX
  [0, 8],    // VII -> I, IX
  [3, 8],    // VIII -> IV, IX
  [5, 6, 7]  // IX -> VI, VII, VIII
];

export function deriveMyceliumSeed(conductance) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < conductance.length; i++) {
    const q = Math.round(conductance[i] * 1000);
    h ^= q & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function stepMycoNetBrick(state, event) {
  if (event.type !== "VOICE_INTERACT") return { patch: null, directive: null, packet: null };
  const idx = clamp(Math.floor(event.voiceIndex), 0, VOICE_COUNT - 1);
  const links = VOICE_LINKS[idx] || [];
  const nextG = state.myconet.conductance.map((g, i) => {
    if (i === idx) return clamp(g + 0.14 * (1 - g), 0.10, 0.99);
    if (links.includes(i)) return clamp(g + 0.04 * (1 - g), 0.10, 0.99);
    return clamp(g * 0.965, 0.10, 0.99);
  });
  const nextU = clamp(state.myconet.shuttleU * 0.78 + VOICE_POLES[idx] * 0.22, -1, 1);
  const seed = deriveMyceliumSeed(nextG);
  return {
    patch: { myconet: { conductance: nextG, shuttleU: nextU } },
    directive: { myceliumSeed: seed, topVoice: nextG.indexOf(Math.max(...nextG)) },
    packet: { from: "MycoNet", to: "Mycelia", payload: `G[${idx}]=${nextG[idx].toFixed(2)} u=${nextU.toFixed(2)}` }
  };
}

export function stepGlionBrick(state, event) {
  if (event.type !== "VOICE_INTERACT" && event.type !== "AXIS_MOVED") {
    return { patch: null, directive: null, packet: null };
  }
  const now = event.ts || 0;
  const dtSec = state.lastTs > 0 ? Math.max(0.2, (now - state.lastTs) / 1000) : 3.0;
  const cadenceBoost = dtSec < 2.2 ? 0.14 : -0.05;
  const eFast = clamp(state.glion.eFast * 0.86 + 0.10 + cadenceBoost, 0.08, 0.98);
  const gSlow = clamp(state.glion.gSlow * 0.94 + 0.065, 0.12, 0.98);
  const density = state.glion.densityOverride !== "auto"
    ? state.glion.densityOverride
    : (gSlow >= 0.58 ? "deep" : (eFast >= 0.68 ? "concise" : "balanced"));
  return {
    patch: { glion: { ...state.glion, eFast, gSlow } },
    directive: { density },
    packet: { from: "Glion", to: "Adapter", payload: `e=${eFast.toFixed(2)} g=${gSlow.toFixed(2)} d=${density}` }
  };
}

export function stepNeuroModBrick(state, event) {
  if (event.type !== "VOICE_INTERACT" && event.type !== "CURIOSITY_PULSE") {
    return { patch: null, directive: null, packet: null };
  }
  let { tonic, phasic, streakVoice, streakCount } = state.neuromod;
  const curIdx = event.type === "VOICE_INTERACT"
    ? clamp(Math.floor(event.voiceIndex), 0, VOICE_COUNT - 1)
    : state.lastVoice;

  if (event.type === "CURIOSITY_PULSE") {
    phasic = clamp(phasic + 0.25, 0.15, 0.98);
  } else if (streakVoice === curIdx) {
    streakCount += 1;
    tonic = clamp(tonic + 0.06, 0.15, 0.95);
    phasic = clamp(phasic + 0.09, 0.15, 0.95);
  } else {
    streakVoice = curIdx;
    streakCount = 1;
    tonic = clamp(tonic * 0.92 + 0.05, 0.15, 0.95);
    phasic = clamp(phasic * 0.80 + 0.08, 0.15, 0.95);
  }

  const exploreMode = event.type === "CURIOSITY_PULSE" || phasic > tonic;
  const links = VOICE_LINKS[curIdx] || [];
  let bestIdx = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < VOICE_COUNT; i++) {
    if (i === curIdx) continue;
    const g = state.myconet.conductance[i];
    const linked = links.includes(i) ? 0.35 : 0.0;
    const poleDist = Math.abs(VOICE_POLES[i] - VOICE_POLES[curIdx]);
    const score = exploreMode ? (1 - g) * 0.65 + poleDist * 0.45 : g * 0.55 + linked + (1 - poleDist) * 0.15;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return {
    patch: { neuromod: { tonic, phasic, streakVoice, streakCount } },
    directive: { nextDoorVoice: bestIdx, exploreMode },
    packet: { from: "NeuroMod", to: "Adapter", payload: `door=${bestIdx} mode=${exploreMode ? "explore" : "focus"}` }
  };
}

export function defaultDirectivesFor(s) {
  const density = s.glion.densityOverride !== "auto"
    ? s.glion.densityOverride
    : (s.glion.gSlow >= 0.58 ? "deep" : (s.glion.eFast >= 0.68 ? "concise" : "balanced"));
  return {
    density,
    nextDoorVoice: 1,
    exploreMode: s.neuromod.phasic > s.neuromod.tonic,
    myceliumSeed: deriveMyceliumSeed(s.myconet.conductance)
  };
}

export function createSocietyEngine({ store, bus, bricks = [stepMycoNetBrick, stepGlionBrick, stepNeuroModBrick] }) {
  let state = store.load();
  let lastDirectives = defaultDirectivesFor(state);

  function peekStorage() {
    if (typeof store.peek !== "function") {
      return { supported: false, ok: true, exists: false, state: null };
    }
    const snap = store.peek();
    return { supported: true, ok: snap.ok === true, exists: snap.exists === true, state: snap.state || null };
  }

  function syncFromStorage(reason = "sync") {
    const snap = peekStorage();
    state = (snap.exists && snap.state) ? snap.state : createBaselineState();
    lastDirectives = defaultDirectivesFor(state);
    bus.recordPacket("Mycelia", "Society", `SYNC ${reason} enabled=${state.enabled}`);
    bus.emit("STATE_CHANGED", { state, directives: lastDirectives });
    return { state, directives: lastDirectives };
  }

  function dispatch(event) {
    if (!event || typeof event.type !== "string") {
      return { state, directives: lastDirectives };
    }

    if (event.type === "SYNC_FROM_STORAGE") {
      return syncFromStorage(event.reason || "external");
    }

    if (event.type === "TOGGLE_SOCIETY") {
      // Strict boolean true required to enable (REVIEW-v2.1)
      const nextEnabled = event.enabled === true;
      const snap = peekStorage();
      let saved = false;

      if (nextEnabled) {
        const baseState = (snap.supported && snap.ok)
          ? (snap.exists && snap.state ? snap.state : createBaselineState())
          : state;
        state = { ...baseState, enabled: true };
        lastDirectives = defaultDirectivesFor(state);
        saved = store.save(state);
        bus.recordPacket("UI", "Society", "ENABLE opt-in");
      } else {
        // Re-read storage before persisting pause (claude-0108 #1):
        // if another tab already forgot (or storage never existed), never write forgotten data back.
        if (snap.supported && snap.ok) {
          if (!snap.exists || !snap.state) {
            state = createBaselineState();
            lastDirectives = defaultDirectivesFor(state);
            bus.recordPacket("Mycelia", "Society", "SYNC pre-pause honored external forget");
            bus.emit("STATE_CHANGED", { state, directives: lastDirectives, saved: false });
            return { state, directives: lastDirectives, saved: false };
          }
          const wasStoredEnabled = snap.state.enabled === true;
          state = { ...snap.state, enabled: false };
          lastDirectives = defaultDirectivesFor(state);
          if (wasStoredEnabled) {
            saved = store.save(state);
          }
        } else {
          const wasEnabled = state.enabled;
          state = { ...state, enabled: false };
          lastDirectives = defaultDirectivesFor(state);
          if (wasEnabled) {
            saved = store.save(state);
          }
        }
        bus.recordPacket("UI", "Society", "PAUSE");
      }

      bus.emit("STATE_CHANGED", { state, directives: lastDirectives, saved });
      return { state, directives: lastDirectives, saved };
    }

    if (event.type === "RESET_SOCIETY") {
      const cleared = typeof store.clear === "function" ? store.clear() : (store.reset(), true);
      state = createBaselineState(); // enabled remains false (claude-0071 #2)
      lastDirectives = defaultDirectivesFor(state);
      // Clear in-memory bus log on Forget (claude-0108 / REVIEW-v2.1 note 3)
      if (typeof bus.clearPackets === "function") {
        bus.clearPackets();
      }
      bus.emit("STATE_CHANGED", { state, directives: lastDirectives, cleared });
      return { state, directives: lastDirectives, cleared };
    }

    // Atomic in-memory + storage import with pre-save storage re-read (claude-0108 #1)
    if (event.type === "IMPORT_SPORE") {
      const imported = decodeSpore(event.raw);
      const snap = peekStorage();
      let liveEnabled = state.enabled;
      if (snap.supported && snap.ok) {
        liveEnabled = Boolean(snap.exists && snap.state && snap.state.enabled === true);
      }
      const keepEnabled = event.enable === true ? true : liveEnabled;
      state = { ...imported, enabled: keepEnabled };
      lastDirectives = defaultDirectivesFor(state);
      let saved = false;
      if (state.enabled) {
        saved = store.save(state);
      }
      bus.recordPacket("MycoLink", "Mycelia", "IMPORT spore-v1");
      bus.emit("STATE_CHANGED", { state, directives: lastDirectives, saved });
      return { state, directives: lastDirectives, saved };
    }

    if (!state.enabled) {
      return { state, directives: lastDirectives };
    }

    // Re-read storage before mutating/saving to narrow cross-tab races (REVIEW-v2.1 #1)
    const latest = peekStorage();
    if (latest.supported && latest.ok) {
      if (!latest.exists || !latest.state || latest.state.enabled !== true) {
        // Another tab forgot or paused the layer; honor it instead of resurrecting stale state
        state = (latest.exists && latest.state) ? latest.state : createBaselineState();
        lastDirectives = defaultDirectivesFor(state);
        bus.recordPacket("Mycelia", "Society", "SYNC pre-save honored external off/forget");
        bus.emit("STATE_CHANGED", { state, directives: lastDirectives });
        return { state, directives: lastDirectives };
      }
      // Adopt fresher state from another tab before applying this event
      state = latest.state;
    }

    const isKnownBuiltIn =
      event.type === "VOICE_INTERACT" ||
      event.type === "AXIS_MOVED" ||
      event.type === "CURIOSITY_PULSE";

    const eventTs = event.ts || Date.now();
    let nextState = { ...state, steps: state.steps + 1 };
    if (event.type === "VOICE_INTERACT") nextState.lastVoice = clamp(Math.floor(event.voiceIndex), 0, VOICE_COUNT - 1);
    if (event.type === "AXIS_MOVED") nextState.axis = clamp(Math.round(event.axis), 0, 100);

    const directives = { ...lastDirectives };
    let anyBrickEffect = false;
    const pendingPackets = [];
    for (const brick of bricks) {
      const res = brick(nextState, event);
      if (res.patch) {
        nextState = { ...nextState, ...res.patch };
        anyBrickEffect = true;
      }
      if (res.directive) {
        Object.assign(directives, res.directive);
        anyBrickEffect = true;
      }
      if (res.packet) {
        pendingPackets.push(res.packet);
        anyBrickEffect = true;
      }
    }

    // Ignore unknown event types without incrementing steps or writing storage (REVIEW-v2.1 note 6b)
    if (!isKnownBuiltIn && !anyBrickEffect) {
      return { state, directives: lastDirectives, saved: false };
    }

    for (const pkt of pendingPackets) {
      bus.recordPacket(pkt.from, pkt.to, pkt.payload, eventTs);
    }

    nextState.lastTs = eventTs;
    state = nextState;
    lastDirectives = directives;
    const saved = store.save(state);
    bus.emit("STATE_CHANGED", { state, directives, saved });
    return { state, directives, saved };
  }

  return {
    getState: () => state,
    getDirectives: () => lastDirectives,
    dispatch
  };
}
