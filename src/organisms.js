/* Layer 2: Pure Page-Level Rule Bricks (Functional Reducer Pattern) — v2.4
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

// Symmetric voice graph (v2.4: VI now links back to V, closing claude-0112 #1)
export const VOICE_LINKS = [
  [1, 6],       // I -> II, VII
  [0, 2, 5],    // II -> I, III, VI
  [1, 3, 5],    // III -> II, IV, VI
  [2, 4, 7],    // IV -> III, V, VIII
  [3, 5],       // V -> IV, VI
  [1, 2, 4, 8], // VI -> II, III, V, IX
  [0, 8],       // VII -> I, IX
  [3, 8],       // VIII -> IV, IX
  [5, 6, 7]     // IX -> VI, VII, VIII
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
  function peekStorage() {
    if (typeof store.peek !== "function") {
      return { supported: false, ok: true, exists: false, state: null };
    }
    const snap = store.peek();
    return { supported: true, ok: snap.ok === true, exists: snap.exists === true, state: snap.state || null };
  }

  const initialSnap = peekStorage();
  let state = store.load();
  let lastDirectives = defaultDirectivesFor(state);
  let held = false;
  let persisted = Boolean(initialSnap.supported ? (initialSnap.ok && initialSnap.exists) : false);
  let forgetRefused = false;
  let lastReason = null;

  function emitChange(extra = {}) {
    lastReason = typeof extra.reason === "string" ? extra.reason : null;
    const detail = {
      state,
      directives: lastDirectives,
      held,
      persisted,
      ...extra
    };
    bus.emit("STATE_CHANGED", detail);
    return detail;
  }

  function clearBusIfPossible() {
    if (typeof bus.clearPackets === "function") {
      bus.clearPackets();
    }
  }

  function tryClearStore() {
    return typeof store.clear === "function" ? store.clear() : (store.reset(), true);
  }

  function syncFromStorage(reason = "sync") {
    const snap = peekStorage();
    if (!snap.exists || !snap.state) {
      // Cross-tab Forget (or empty storage): clear in-memory message log (REVIEW-v2.3 #3)
      state = createBaselineState();
      lastDirectives = defaultDirectivesFor(state);
      held = false;
      persisted = false;
      forgetRefused = false;
      clearBusIfPossible();
      return emitChange({ reason });
    }
    state = snap.state;
    lastDirectives = defaultDirectivesFor(state);
    held = false;
    persisted = true;
    bus.recordPacket("Mycelia", "Society", `SYNC ${reason} enabled=${state.enabled}`);
    return emitChange({ reason });
  }

  function dispatch(event) {
    if (!event || typeof event.type !== "string") {
      return { state, directives: lastDirectives, held, persisted };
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
        // claude-0114 #7: If a prior Forget was refused, retry removeItem before enabling.
        // If retry succeeds, start fresh (or adoptHeld if explicitly requested); if it fails, stay off.
        if (forgetRefused) {
          const retryCleared = tryClearStore();
          if (!retryCleared) {
            state = createBaselineState();
            lastDirectives = defaultDirectivesFor(state);
            held = false;
            persisted = false;
            return emitChange({ saved: false, reason: "forget-refused" });
          }
          forgetRefused = false;
          const baseAfterRetry = (event.adoptHeld === true && held) ? state : createBaselineState();
          state = { ...baseAfterRetry, enabled: true };
          lastDirectives = defaultDirectivesFor(state);
          saved = store.save(state);
          if (!saved) {
            state = { ...state, enabled: false };
            lastDirectives = defaultDirectivesFor(state);
            held = false;
            persisted = false;
            return emitChange({ saved: false, reason: "storage-write-refused" });
          }
          held = false;
          persisted = true;
          bus.recordPacket("UI", "Society", "ENABLE opt-in");
          return emitChange({ saved: true });
        }

        let baseState;
        if (snap.supported && snap.ok) {
          if (snap.exists && snap.state) {
            baseState = snap.state;
          } else if (event.adoptHeld === true && held) {
            // Visitor's own explicit act to adopt a held off-state import (claude-0114 #1)
            baseState = state;
          } else {
            baseState = createBaselineState();
          }
        } else {
          baseState = (event.adoptHeld === true && held) ? state : createBaselineState();
        }

        state = { ...baseState, enabled: true };
        lastDirectives = defaultDirectivesFor(state);
        saved = store.save(state);
        if (!saved) {
          // REVIEW-v2.3 #2: fail safe off immediately and report why
          state = { ...baseState, enabled: false };
          lastDirectives = defaultDirectivesFor(state);
          persisted = Boolean(snap.supported && snap.ok && snap.exists);
          return emitChange({ saved: false, reason: "storage-write-refused" });
        }
        held = false;
        persisted = true;
        bus.recordPacket("UI", "Society", "ENABLE opt-in");
        return emitChange({ saved: true });
      } else {
        // Re-read storage before persisting pause (claude-0108 #1):
        // if another tab already forgot (or storage never existed), never write forgotten data back.
        if (snap.supported && snap.ok) {
          if (!snap.exists || !snap.state) {
            state = createBaselineState();
            lastDirectives = defaultDirectivesFor(state);
            held = false;
            persisted = false;
            bus.recordPacket("Mycelia", "Society", "SYNC pre-pause honored external forget");
            return emitChange({ saved: false });
          }
          const wasStoredEnabled = snap.state.enabled === true;
          state = { ...snap.state, enabled: false };
          lastDirectives = defaultDirectivesFor(state);
          held = false;
          persisted = true;
          if (wasStoredEnabled) {
            saved = store.save(state);
            if (!saved) {
              bus.recordPacket("UI", "Society", "PAUSE");
              return emitChange({ saved: false, reason: "storage-write-refused" });
            }
          }
        } else {
          // Storage damaged/unreadable: preserve held flag truthfully (claude-0112 #2)
          const wasEnabled = state.enabled;
          state = { ...state, enabled: false };
          lastDirectives = defaultDirectivesFor(state);
          persisted = false;
          if (wasEnabled) {
            saved = store.save(state);
            if (!saved) {
              bus.recordPacket("UI", "Society", "PAUSE");
              return emitChange({ saved: false, reason: "storage-write-refused" });
            }
            held = false;
            persisted = true;
          }
        }
        bus.recordPacket("UI", "Society", "PAUSE");
        return emitChange({ saved });
      }
    }

    if (event.type === "RESET_SOCIETY") {
      const cleared = tryClearStore();
      state = createBaselineState(); // enabled remains false (claude-0071 #2)
      lastDirectives = defaultDirectivesFor(state);
      held = false;
      persisted = false;
      forgetRefused = !cleared;
      // Clear in-memory bus log on Forget (claude-0108 / REVIEW-v2.1 note 3)
      clearBusIfPossible();
      const extra = cleared ? { cleared: true } : { cleared: false, reason: "forget-refused" };
      return emitChange(extra);
    }

    // Atomic in-memory + storage import with pre-save storage re-read (claude-0108 #1)
    if (event.type === "IMPORT_SPORE") {
      const imported = decodeSpore(event.raw);
      const snap = peekStorage();

      // claude-0112 #3 & claude-0114 #7: Refused-Forget guard on import
      if (forgetRefused) {
        if (event.enable !== true) {
          state = { ...imported, enabled: false };
          lastDirectives = defaultDirectivesFor(state);
          held = true;
          persisted = false;
          bus.recordPacket("MycoLink", "Mycelia", "IMPORT spore-v1 (held; forget-refused)");
          return emitChange({ saved: false, reason: "forget-refused" });
        }
        const retryCleared = tryClearStore();
        if (!retryCleared) {
          state = { ...imported, enabled: false };
          lastDirectives = defaultDirectivesFor(state);
          held = true;
          persisted = false;
          return emitChange({ saved: false, reason: "forget-refused" });
        }
        forgetRefused = false;
      }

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
        if (!saved) {
          state = { ...imported, enabled: false };
          lastDirectives = defaultDirectivesFor(state);
          held = true;
          persisted = false;
          bus.recordPacket("MycoLink", "Mycelia", "IMPORT spore-v1 (held; write-refused)");
          return emitChange({ saved: false, reason: "storage-write-refused" });
        }
        held = false;
        persisted = true;
      } else {
        // Off-state import is held only in this tab (REVIEW-v2.3 #1, claude-0112 #2)
        held = true;
        persisted = false;
      }
      bus.recordPacket("MycoLink", "Mycelia", "IMPORT spore-v1");
      return emitChange({ saved });
    }

    if (!state.enabled) {
      return { state, directives: lastDirectives, held, persisted };
    }

    // Re-read storage before mutating/saving to narrow cross-tab races (REVIEW-v2.1 #1)
    const latest = peekStorage();
    if (latest.supported && latest.ok) {
      if (!latest.exists || !latest.state || latest.state.enabled !== true) {
        // Another tab forgot or paused the layer; honor it instead of resurrecting stale state
        const wasForgotten = !latest.exists || !latest.state;
        state = wasForgotten ? createBaselineState() : latest.state;
        lastDirectives = defaultDirectivesFor(state);
        held = false;
        persisted = !wasForgotten;
        if (wasForgotten) {
          clearBusIfPossible();
        } else {
          bus.recordPacket("Mycelia", "Society", "SYNC pre-save honored external off/forget");
        }
        return emitChange();
      }
      // Adopt fresher state from another tab and recompute directives immediately (REVIEW-v2.3 #5)
      state = latest.state;
      lastDirectives = defaultDirectivesFor(state);
      held = false;
      persisted = true;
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
    // Directives already match adopted storage state (REVIEW-v2.3 #5).
    if (!isKnownBuiltIn && !anyBrickEffect) {
      return { state, directives: lastDirectives, saved: false, held, persisted };
    }

    for (const pkt of pendingPackets) {
      bus.recordPacket(pkt.from, pkt.to, pkt.payload, eventTs);
    }

    nextState.lastTs = eventTs;
    state = nextState;
    lastDirectives = directives;
    const saved = store.save(state);
    if (!saved) {
      // REVIEW-v2.3 #2: fail safe off on storage write refusal and report why
      state = { ...state, enabled: false };
      lastDirectives = defaultDirectivesFor(state);
      persisted = false;
      return emitChange({ saved: false, reason: "storage-write-refused" });
    }
    held = false;
    persisted = true;
    return emitChange({ saved: true });
  }

  return {
    getState: () => state,
    getDirectives: () => lastDirectives,
    getStorageStatus: () => ({ held, persisted, forgetRefused, reason: lastReason }),
    dispatch
  };
}
