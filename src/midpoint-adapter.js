/* Layer 3: Progressive-Enhancement DOM Adapter (Adapter Pattern) — v2.4
 * CC0-1.0 · Zero dependencies · Strict CSP-safe (no unsafe DOM HTML injection)
 * Attaches passively to #axisSlider, #voiceList .voice, and #mycelium.
 * Starts strictly off until the visitor opts in via TOGGLE_SOCIETY(enabled: true).
 * Handles cross-tab `storage` events, optional signal-only BroadcastChannel Forget
 * fast-path, bfcache `pageshow` (persisted), and `pagehide` unload gating
 * (preserved across post-pagehide storage events; always allowing Forget).
 */
import { createBaselineState, createSporeStore, DEFAULT_STORAGE_KEY, encodeSpore, readOfferedSpore } from "./spore-store.js";
import { createMycoLinkBus } from "./mycolink-bus.js";
import { createSocietyEngine, defaultDirectivesFor } from "./organisms.js";

export function attachLivingSocietyToMidpoint(doc = document, win = window, opts = {}) {
  const storageKey = typeof opts.storageKey === "string" && opts.storageKey ? opts.storageKey : DEFAULT_STORAGE_KEY;
  const storage = (() => {
    try { return win.localStorage; } catch (_e) { return null; }
  })();
  const store = createSporeStore(storage, storageKey);
  const bus = createMycoLinkBus(24);
  const engine = createSocietyEngine({ store, bus });
  const baselineDirectives = defaultDirectivesFor(createBaselineState());

  let syncing = false;
  let unloading = false; // Separate from syncing so post-pagehide storage events never lift it (REVIEW-v2.3 #4)
  const cleanups = [];

  // Optional signal-only BroadcastChannel fast-path for Forget (never carries state; localStorage stays source of truth)
  let channel = null;
  const useBC = opts.useBroadcastChannel !== false;
  const BroadcastChannelCtor = opts.BroadcastChannelCtor || (win && win.BroadcastChannel) || (typeof globalThis !== "undefined" ? globalThis.BroadcastChannel : null);
  if (useBC && typeof BroadcastChannelCtor === "function") {
    try {
      channel = new BroadcastChannelCtor(opts.channelName || "living-society-sync");
      const onChannelMessage = (ev) => {
        const data = ev && ev.data;
        if (data && data.type === "FORGET" && data.storageKey === storageKey) {
          reloadFromStorage("broadcast-forget");
        }
      };
      if (typeof channel.addEventListener === "function") {
        channel.addEventListener("message", onChannelMessage);
      } else {
        channel.onmessage = onChannelMessage;
      }
      cleanups.push(() => {
        try {
          if (channel && typeof channel.removeEventListener === "function") {
            channel.removeEventListener("message", onChannelMessage);
          }
          if (channel && typeof channel.close === "function") {
            channel.close();
          }
        } catch (_e) { /* ignore close errors */ }
      });
    } catch (_e) {
      channel = null;
    }
  }

  function applyDirectivesToDom(state, directives) {
    const root = doc && doc.documentElement ? doc.documentElement : null;
    if (!root || !root.dataset) return;
    // Keep baseline DOM attributes while layer is off (REVIEW-v2.1 note 6a)
    const active = state.enabled === true ? directives : baselineDirectives;
    root.dataset.societyEnabled = String(state.enabled);
    root.dataset.societyDensity = active.density;
    root.dataset.societyNextDoor = String(active.nextDoorVoice);
    root.dataset.myceliumSeed = String(active.myceliumSeed);
  }

  function guardedDispatch(event) {
    if (!event) return { state: engine.getState(), directives: engine.getDirectives() };
    // Always allow Forget (RESET_SOCIETY), even while unloading or syncing
    if ((syncing || unloading) && event.type !== "RESET_SOCIETY") {
      return { state: engine.getState(), directives: engine.getDirectives(), ignored: true };
    }
    const res = engine.dispatch(event);
    if (event.type === "RESET_SOCIETY" && res && res.cleared === true && channel) {
      try {
        channel.postMessage({ type: "FORGET", storageKey });
      } catch (_e) { /* ignore post errors */ }
    }
    return res;
  }

  function reloadFromStorage(reason) {
    const prevSyncing = syncing;
    syncing = true;
    try {
      return engine.dispatch({ type: "SYNC_FROM_STORAGE", reason });
    } finally {
      syncing = prevSyncing;
    }
  }

  const axisSlider = doc && typeof doc.getElementById === "function" ? doc.getElementById("axisSlider") : null;
  if (axisSlider && typeof axisSlider.addEventListener === "function") {
    const onAxisChange = () => {
      guardedDispatch({ type: "AXIS_MOVED", axis: Number(axisSlider.value), ts: Date.now() });
    };
    axisSlider.addEventListener("change", onAxisChange);
    cleanups.push(() => axisSlider.removeEventListener && axisSlider.removeEventListener("change", onAxisChange));
  }

  const voiceList = doc && typeof doc.getElementById === "function" ? doc.getElementById("voiceList") : null;
  if (voiceList && typeof voiceList.addEventListener === "function") {
    const onVoiceClick = (ev) => {
      const btn = ev && ev.target && ev.target.closest ? ev.target.closest("button.voice") : null;
      if (!btn) return;
      const buttons = Array.from(voiceList.querySelectorAll("button.voice"));
      const idx = buttons.indexOf(btn);
      if (idx >= 0) {
        guardedDispatch({ type: "VOICE_INTERACT", voiceIndex: idx, ts: Date.now() });
      }
    };
    voiceList.addEventListener("click", onVoiceClick);
    cleanups.push(() => voiceList.removeEventListener && voiceList.removeEventListener("click", onVoiceClick));
  }

  // Cross-tab sync, bfcache restore, and pagehide gating (claude-0108 #2, REVIEW-v2.3 #4)
  if (win && typeof win.addEventListener === "function") {
    const onStorage = (ev) => {
      if (ev && ev.storageArea && storage && ev.storageArea !== storage) return;
      if (ev && ev.key !== null && ev.key !== undefined && ev.key !== storageKey) return;
      reloadFromStorage("storage");
    };
    const onPageShow = (ev) => {
      if (ev && ev.persisted === true) {
        unloading = false;
        reloadFromStorage("pageshow");
      }
    };
    const onPageHide = () => {
      unloading = true;
    };
    win.addEventListener("storage", onStorage);
    win.addEventListener("pageshow", onPageShow);
    win.addEventListener("pagehide", onPageHide);
    cleanups.push(() => {
      if (win.removeEventListener) {
        win.removeEventListener("storage", onStorage);
        win.removeEventListener("pageshow", onPageShow);
        win.removeEventListener("pagehide", onPageHide);
      }
    });
  }

  const unsub = bus.subscribe("STATE_CHANGED", ({ state, directives }) => {
    applyDirectivesToDom(state, directives);
  });
  cleanups.push(unsub);
  applyDirectivesToDom(engine.getState(), engine.getDirectives());

  return {
    engine,
    bus,
    dispatch: guardedDispatch,
    reloadFromStorage,
    forget: () => guardedDispatch({ type: "RESET_SOCIETY" }),
    setReloading: (flag) => {
      syncing = flag === true;
      if (flag === false) unloading = false;
    },
    isReloading: () => syncing || unloading,
    exportSpore: () => encodeSpore(engine.getState()),
    readOfferedSpore,
    importSpore: (raw, importOpts = {}) =>
      guardedDispatch({ type: "IMPORT_SPORE", raw, enable: importOpts.enable === true }).state,
    destroy: () => {
      for (const fn of cleanups.splice(0)) fn();
    }
  };
}
