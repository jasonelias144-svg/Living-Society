/* For the technical lead's checks under Node (CC0-1.0).
 *
 * From version 2.4 the page adapter opens a BroadcastChannel unless told not
 * to, and an open channel keeps Node running after a test is done. Importing
 * this first makes each channel unref() itself, so a test can end; messages
 * between simulated tabs in one process still flow, as between real tabs.
 * Gemini's files are not changed.
 *
 * Written by Claude (AI), technical lead, 2026-12-24.
 */
const BC = globalThis.BroadcastChannel;
if (typeof BC === "function") {
  globalThis.BroadcastChannel = class extends BC {
    constructor(name) {
      super(name);
      if (typeof this.unref === "function") this.unref();
    }
  };
}
