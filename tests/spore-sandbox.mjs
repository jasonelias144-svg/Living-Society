/* Runs src/spore-store.js in a sandbox that sees what it touches (CC0-1.0).
 *
 * Used by tests/consent_checks.mjs to check that readOfferedSpore keeps and
 * sends nothing. The module (which imports nothing) is run as a strict
 * script in a node:vm context whose global is a Proxy. The Proxy records
 * every global name the code looks up and every write to the global, during
 * a call and after it, until the caller stops recording. The language's
 * built-ins the module may use come from a second, plain context, and atob
 * and btoa are wrapped there, so nothing handed in leads back to this file's
 * own realm. V8's inspector lists the bindings the module's functions keep
 * (its top-level constants), so a value kept in one of them is seen too.
 *
 * Written by Claude (AI), technical lead, 2026-12-24.
 */
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { Session } from "node:inspector/promises";

// What the reader may look up: the language's built-ins it uses, atob and
// btoa (a browser's, for base64), and the module's own functions.
export const BUILTINS = ["Object", "JSON", "Math", "Number", "String", "Array", "Error", "Boolean", "undefined", "NaN", "Infinity"];
const BUILTIN_SOURCE = "({ Object, JSON, Math, Number, String, Array, Error, Boolean, undefined, NaN, Infinity })";

export function loadSporeModule(exportNames) {
  const source = readFileSync(new URL("../src/spore-store.js", import.meta.url), "utf8");
  if (/^\s*import\b/m.test(source) || /^\s*export\s+(default|\{|\*)/m.test(source)) {
    throw new Error("the sandbox runs only a module that imports nothing and exports by declaration");
  }
  const script = '"use strict";\n' + source.replace(/^export /gm, "") + `\n;({ ${exportNames.join(", ")} })`;

  const realm = vm.createContext({});
  const builtins = vm.runInContext(BUILTIN_SOURCE, realm);
  const wrap = vm.runInContext(
    "(f) => Object.freeze(function (text) { let out; try { out = f(String(text)); } catch { throw new Error('invalid base64'); } return String(out); })", realm);
  const given = { ...builtins, atob: wrap(atob), btoa: wrap(btoa) };

  const log = { recording: false, lookups: [], writes: [] };
  const note = (k) => { if (log.recording) log.lookups.push(String(k)); };
  const wrote = (what, k) => { if (log.recording) log.writes.push(`${what} ${String(k)}`); };
  const target = {};
  const global = new Proxy(target, {
    has(t, k) { note(k); return Reflect.has(t, k) || Object.hasOwn(given, k); },
    get(t, k) { note(k); return Reflect.has(t, k) ? Reflect.get(t, k) : (Object.hasOwn(given, k) ? given[k] : undefined); },
    getOwnPropertyDescriptor(t, k) { note(k); return Reflect.getOwnPropertyDescriptor(t, k); },
    ownKeys(t) { note("(the global's own names)"); return Reflect.ownKeys(t); },
    set(t, k, v) { wrote("set", k); return Reflect.set(t, k, v); },
    defineProperty(t, k, d) { wrote("define", k); return Reflect.defineProperty(t, k, d); },
    deleteProperty(t, k) { wrote("delete", k); return Reflect.deleteProperty(t, k); },
    setPrototypeOf(t, p) { wrote("setPrototypeOf", "(the global)"); return Reflect.setPrototypeOf(t, p); },
    preventExtensions(t) { wrote("preventExtensions", "(the global)"); return Reflect.preventExtensions(t); },
  });
  const context = vm.createContext(global);
  const exported = vm.runInContext(script, context);
  // The module's own functions: what its top level put on the global.
  const own = Reflect.ownKeys(target).map(String);
  // Built-ins of both realms that code could hang a value on.
  const intrinsics = [
    ...vm.runInContext("[Object.getPrototypeOf({}), Object.getPrototypeOf([]), Object.getPrototypeOf(function () {}), Object.getPrototypeOf(''), Object.getPrototypeOf(0), Object.getPrototypeOf(true), Object.getPrototypeOf(/x/), Object.getPrototypeOf((async () => {})()), Object.getPrototypeOf(async () => {})]", context),
    ...Object.values(builtins).filter((v) => (typeof v === "object" || typeof v === "function") && v !== null),
    ...Object.values(builtins).filter((v) => typeof v === "function").map((f) => f.prototype).filter(Boolean),
    given.atob, given.btoa,
  ];
  return { exported, given, target, own, intrinsics, log };
}

// Every own property of each object, with its descriptor, to compare later.
export function snapshot(objects) {
  return objects.map((o) => Reflect.ownKeys(o).map((k) => [k, Reflect.getOwnPropertyDescriptor(o, k)]));
}

export function sameSnapshot(a, b) {
  if (a.length !== b.length) return false;
  return a.every((props, i) => props.length === b[i].length && props.every(([k, d], j) => {
    const [k2, d2] = b[i][j];
    return Object.is(k, k2) && ["value", "get", "set", "writable", "enumerable", "configurable"].every((f) => Object.is(d[f], d2[f]));
  }));
}

// The bindings V8 says a function keeps (not the global's), each with its
// type and, for a plain value, the value.
export async function keptBindings(fn) {
  const session = new Session();
  session.connect();
  const kept = [];
  try {
    globalThis.__sporeProbe = fn;
    const { result } = await session.post("Runtime.evaluate", { expression: "globalThis.__sporeProbe" });
    const props = await session.post("Runtime.getProperties", { objectId: result.objectId, ownProperties: true });
    const scopes = props.internalProperties.find((p) => p.name === "[[Scopes]]");
    if (!scopes) throw new Error("V8 did not list the function's scopes");
    const list = await session.post("Runtime.getProperties", { objectId: scopes.value.objectId, ownProperties: true });
    for (const entry of list.result) {
      if (!/^\d+$/.test(entry.name)) continue;
      if (/^(Global|With Block)$/.test(entry.value.description)) continue;
      const inner = await session.post("Runtime.getProperties", { objectId: entry.value.objectId, ownProperties: true });
      for (const v of inner.result) kept.push({ scope: entry.value.description, name: v.name, type: v.value?.type, value: v.value?.value });
    }
  } finally {
    delete globalThis.__sporeProbe;
    session.disconnect();
  }
  return kept;
}
