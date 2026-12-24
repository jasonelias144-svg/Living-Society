/* Layer 0: Persistence & Spore Codec (Repository Pattern) — v2.4
 * CC0-1.0 · Zero dependencies · Zero DOM access · Format: spore-v1
 * Includes readOfferedSpore() for Handbook Decisions 0028 & 0029:
 * pure, stateless, 1,024-char cap, deeply frozen non-identifying signals.
 */
export const SPORE_SCHEMA_VERSION = 1;
export const SPORE_MAX_LENGTH = 1024;
export const VOICE_COUNT = 9; // Matches the 9 midpoint voices (I..IX)
export const DEFAULT_STORAGE_KEY = "open_project_living_society_v1";

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function createBaselineState() {
  return {
    v: SPORE_SCHEMA_VERSION,
    sessions: 1,
    steps: 0,
    enabled: false, // Strictly opt-in by default (claude-0071 #1)
    axis: 50,       // 0..100, matches #axisSlider (50 = midpoint 1)
    lastVoice: 0,
    lastTs: 0,
    myconet: {
      conductance: Array(VOICE_COUNT).fill(0.25),
      shuttleU: 0.0
    },
    glion: {
      eFast: 0.30,
      gSlow: 0.25,
      densityOverride: "auto" // auto | concise | balanced | deep
    },
    neuromod: {
      tonic: 0.55,
      phasic: 0.35,
      streakVoice: 0,
      streakCount: 0
    }
  };
}

export function sanitizeState(raw) {
  const base = createBaselineState();
  if (!raw || typeof raw !== "object") return base;
  const gIn = raw.myconet && Array.isArray(raw.myconet.conductance) ? raw.myconet.conductance : [];
  const conductance = Array.from({ length: VOICE_COUNT }, (_, i) =>
    clamp(Number.isFinite(Number(gIn[i])) ? Number(gIn[i]) : 0.25, 0.10, 0.99)
  );
  return {
    v: SPORE_SCHEMA_VERSION,
    sessions: Math.max(1, Math.floor(Number(raw.sessions) || 1)),
    steps: Math.max(0, Math.floor(Number(raw.steps) || 0)),
    enabled: raw.enabled === true, // Strict opt-in; only boolean true enables
    axis: clamp(Math.round(Number.isFinite(Number(raw.axis)) ? Number(raw.axis) : 50), 0, 100),
    lastVoice: clamp(Math.floor(Number(raw.lastVoice) || 0), 0, VOICE_COUNT - 1),
    lastTs: Math.max(0, Number(raw.lastTs) || 0),
    myconet: {
      conductance,
      shuttleU: clamp(Number(raw.myconet && raw.myconet.shuttleU) || 0, -1, 1)
    },
    glion: {
      eFast: clamp(Number(raw.glion && raw.glion.eFast) || 0.30, 0.08, 0.98),
      gSlow: clamp(Number(raw.glion && raw.glion.gSlow) || 0.25, 0.12, 0.98),
      densityOverride: ["auto", "concise", "balanced", "deep"].includes(raw.glion && raw.glion.densityOverride)
        ? raw.glion.densityOverride
        : "auto"
    },
    neuromod: {
      tonic: clamp(Number(raw.neuromod && raw.neuromod.tonic) || 0.55, 0.15, 0.95),
      phasic: clamp(Number(raw.neuromod && raw.neuromod.phasic) || 0.35, 0.15, 0.95),
      streakVoice: clamp(Math.floor(Number(raw.neuromod && raw.neuromod.streakVoice) || 0), 0, VOICE_COUNT - 1),
      streakCount: Math.max(0, Math.floor(Number(raw.neuromod && raw.neuromod.streakCount) || 0))
    }
  };
}

function toBase64(str) {
  if (typeof btoa === "function") return btoa(str);
  return Buffer.from(str, "utf8").toString("base64");
}

function fromBase64(b64) {
  if (typeof atob === "function") return atob(b64);
  return Buffer.from(b64, "base64").toString("utf8");
}

export function encodeSpore(state) {
  const s = sanitizeState(state);
  const compact = {
    v: SPORE_SCHEMA_VERSION,
    s: s.sessions,
    a: s.axis,
    u: Math.round(s.myconet.shuttleU * 100),
    e: Math.round(s.glion.eFast * 100),
    gs: Math.round(s.glion.gSlow * 100),
    nt: Math.round(s.neuromod.tonic * 100),
    np: Math.round(s.neuromod.phasic * 100),
    g: s.myconet.conductance.map((x) => Math.round(x * 100))
  };
  return toBase64(JSON.stringify(compact));
}

export function decodeSpore(rawStr) {
  const trimmed = String(rawStr || "").trim();
  if (!trimmed || trimmed.length > SPORE_MAX_LENGTH) {
    throw new Error("Invalid spore length");
  }
  const jsonText = trimmed.startsWith("{") ? trimmed : fromBase64(trimmed);
  const obj = JSON.parse(jsonText);
  if (!obj || obj.v !== SPORE_SCHEMA_VERSION || !Array.isArray(obj.g) || obj.g.length !== VOICE_COUNT) {
    throw new Error("Unsupported or malformed spore-v1 payload");
  }
  return sanitizeState({
    enabled: false,
    sessions: obj.s,
    axis: obj.a,
    myconet: {
      conductance: obj.g.map((n) => Number(n) / 100),
      shuttleU: Number(obj.u) / 100
    },
    glion: {
      eFast: Number(obj.e) / 100,
      gSlow: Number(obj.gs) / 100
    },
    neuromod: {
      tonic: Number(obj.nt) / 100,
      phasic: Number(obj.np) / 100
    }
  });
}

/* Decisions 0028 & 0029: Pure, side-effect-free reader for a visitor-offered Spore.
 * - Matches decodeSpore's 1,024-character limit (single limit across the library).
 * - Never writes storage, never touches network, never throws.
 * - Returns a deeply frozen snapshot of non-identifying ambient signals (no name,
 *   no timestamps, no text, no session/step counters) with visibility: "visitor-only".
 */
export function readOfferedSpore(rawStr) {
  const trimmed = typeof rawStr === "string" ? rawStr.trim() : "";
  if (!trimmed || trimmed.length > SPORE_MAX_LENGTH) {
    return Object.freeze({ ok: false, reason: "invalid-length" });
  }
  let s;
  try {
    s = decodeSpore(trimmed);
  } catch (_err) {
    return Object.freeze({ ok: false, reason: "malformed-spore" });
  }

  const ranked = s.myconet.conductance
    .map((weight, idx) => ({ idx, weight }))
    .sort((a, b) => (b.weight !== a.weight ? b.weight - a.weight : a.idx - b.idx));
  const dominantVoices = Object.freeze([ranked[0].idx, ranked[1].idx]);
  const poleBalance = Math.round(s.myconet.shuttleU * 100) / 100;
  const tempo = s.glion.eFast < 0.35 ? "calm" : (s.glion.eFast < 0.65 ? "steady" : "brisk");
  const depth = s.glion.gSlow < 0.35 ? "light" : (s.glion.gSlow < 0.58 ? "balanced" : "deep");
  const curiosity = s.neuromod.phasic > s.neuromod.tonic ? "explore" : "focus";

  return Object.freeze({
    ok: true,
    visibility: "visitor-only",
    signals: Object.freeze({
      dominantVoices,
      poleBalance,
      tempo,
      depth,
      curiosity,
      axis: s.axis
    })
  });
}

export function createSporeStore(storageAdapter, key = DEFAULT_STORAGE_KEY) {
  let memoryFallback = null;

  function peek() {
    try {
      const raw = storageAdapter ? storageAdapter.getItem(key) : memoryFallback;
      if (!raw) return { exists: false, state: null, ok: true };
      return { exists: true, state: sanitizeState(JSON.parse(raw)), ok: true };
    } catch (_err) {
      return { exists: false, state: null, ok: false };
    }
  }

  function clear() {
    memoryFallback = null;
    try {
      if (storageAdapter) storageAdapter.removeItem(key);
      return true;
    } catch (_err) {
      return false;
    }
  }

  return {
    key,
    peek,
    clear,
    load() {
      const snap = peek();
      if (!snap.exists || !snap.state) return createBaselineState();
      const parsed = { ...snap.state };
      if (parsed.enabled) parsed.sessions += 1;
      return parsed;
    },
    save(state) {
      const clean = sanitizeState(state);
      const serialized = JSON.stringify(clean);
      memoryFallback = serialized;
      try {
        if (storageAdapter) storageAdapter.setItem(key, serialized);
        return true;
      } catch (_err) {
        return false;
      }
    },
    reset() {
      clear();
      // Returns baseline with enabled: false (claude-0071 #2)
      return createBaselineState();
    }
  };
}
