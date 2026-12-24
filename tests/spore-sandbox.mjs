/* Runs src/spore-store.js in a sandbox that sees what it touches (CC0-1.0).
 *
 * Used by tests/consent_checks.mjs to check that readOfferedSpore keeps and
 * sends nothing that this sandbox can see. The module, which must import
 * nothing (its text is refused if it holds import, statically or as
 * import(), or import.meta), is run as a strict script in a node:vm context
 * whose global is a Proxy. The Proxy records every global name the code
 * looks up and every write to the global: while the module loads (kept apart
 * as `load`), and during a call and after it, until the caller stops
 * recording. The language's built-ins the module may use come from a
 * second, plain context, and atob and btoa are wrapped there. In both
 * contexts the function constructors (Function, and the async and generator
 * ones) are replaced with one that reports its use, since a function made
 * from text reaches its context's global. Everything reachable from a list
 * of roots is listed property by property, with each object's prototype and
 * extensibility, so a value hung on any of them is seen: the module and the
 * global it defines, the inputs, all of the other context's globals, and
 * this context's built-ins that code reaches through literals and the
 * errors the engine makes (objects, arrays, functions of each kind, regular
 * expressions, promises, bigints, symbols, array and string iterators, and
 * TypeError and RangeError). So is a change to the legacy RegExp statics
 * (RegExp.input and the rest). V8's inspector lists the bindings the
 * reader keeps (the module's top-level constants), with their values. The
 * caller compares the bindings, the walk and the RegExp statics after every
 * call, and reads the logs of names looked up and writes at the end.
 *
 * It is not a page: an unknown global reads as undefined rather than
 * throwing, and the module's top-level functions are properties of the
 * global, not module bindings. What it can't see: values a function holds
 * in a closure, other than the module's top-level bindings; the internal
 * state of built-ins other than the RegExp statics; objects of this
 * context's that none of the roots reaches (its SyntaxError, its
 * ReferenceError, the iterator helpers' prototypes); code that tells the
 * sandbox from a page (top-level `this`, the two realms, error stacks) or
 * uses V8's stack-trace API; and branches the inputs don't take. It catches
 * ordinary mistakes; it doesn't prove the reader keeps nothing, and the
 * review still reads every line.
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
  if (/\bimport\b/.test(source) || /^\s*export\s+(default|\{|\*)/m.test(source)) {
    throw new Error("the sandbox runs only a module that imports nothing, by any form, and exports by declaration");
  }
  const script = '"use strict";\n' + source.replace(/^export /gm, "") + `\n;({ ${exportNames.join(", ")} })`;

  const log = { recording: false, lookups: [], writes: [] };
  const note = (k) => { if (log.recording) log.lookups.push(String(k)); };
  const wrote = (what, k) => { if (log.recording) log.writes.push(`${what} ${String(k)}`); };
  // Replaces a context's function constructors with one that reports its use.
  const POISON = `(report) => {
    for (const f of [function () {}, async function () {}, function* () {}, async function* () {}]) {
      Object.defineProperty(Object.getPrototypeOf(f), "constructor", { value: function () { report(); throw new Error("a function constructor"); }, writable: true, configurable: true });
    }
  }`;
  const realm = vm.createContext({});
  const builtins = vm.runInContext(BUILTIN_SOURCE, realm);
  vm.runInContext(POISON, realm)(() => note("(a function constructor)"));
  const wrap = vm.runInContext(
    "(f) => Object.freeze(function (text) { let out; try { out = f(String(text)); } catch { throw new Error('invalid base64'); } return String(out); })", realm);
  const given = { ...builtins, atob: wrap(atob), btoa: wrap(btoa) };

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
  given.globalThis = global; // as in a page, the global names itself
  const context = vm.createContext(global);
  vm.runInContext(POISON, context)(() => note("(a function constructor)"));
  // What the module looks up and writes while it loads, kept apart.
  log.recording = true;
  let exported;
  try {
    exported = vm.runInContext(script, context);
  } finally {
    log.recording = false;
  }
  log.load = { lookups: log.lookups.splice(0), writes: log.writes.splice(0) };
  // The module's own functions: what its top level put on the global.
  const own = Reflect.ownKeys(target).map(String);
  // Where to start listing what code could hang a value on: this context's
  // own built-ins (reached through literals, as code reaches them) and the
  // other context's, and the module.
  const roots = [
    target, exported,
    // (A primitive's constructor is read in this context, so it is this
    // context's String, Number or Boolean.)
    ...vm.runInContext(`(() => {
      const iterator = Object.getOwnPropertySymbols(Object.getPrototypeOf([])).find((s) => String(s) === "Symbol(Symbol.iterator)");
      const thrown = (f) => { try { f(); } catch (e) { return e; } };
      return [{}, [], function () {}, async () => {}, function* () {}, async function* () {}, /x/, (async () => {})(),
        ''.constructor, (0).constructor, true.constructor, (0n).constructor, iterator.constructor,
        [].values(), ''[iterator](), 'x'.matchAll(/x/g),
        thrown(() => null.x), thrown(() => (1).toFixed(500))];
    })()`, context),
    ...vm.runInContext("[globalThis, ...Object.getOwnPropertyNames(globalThis).map((k) => globalThis[k])]", realm),
    given.atob, given.btoa,
  ];
  // Inputs made in this context, so nothing in them leads elsewhere.
  const makeInputs = (source) => vm.runInContext(source, context);
  const regExps = [vm.runInContext("/x/.constructor", context), vm.runInContext("RegExp", realm)];
  return { exported, given, target, own, roots, makeInputs, regExps, log, global };
}

// Every object reachable from the roots through own properties (values,
// getters and setters) and prototypes.
export function reachable(roots, skip = []) {
  const seen = new Set();
  const stack = [...roots];
  while (stack.length) {
    const o = stack.pop();
    if (o === null || (typeof o !== "object" && typeof o !== "function") || seen.has(o) || skip.includes(o)) continue;
    seen.add(o);
    stack.push(Reflect.getPrototypeOf(o));
    for (const k of Reflect.ownKeys(o)) {
      const d = Reflect.getOwnPropertyDescriptor(o, k);
      stack.push(d.value, d.get, d.set);
    }
  }
  return seen;
}

// Every own property of each object, with its descriptor, and whether the
// object can still be extended, to compare later.
export function snapshot(objects) {
  return [...objects].map((o) => [o, Object.isExtensible(o), Reflect.getPrototypeOf(o), Reflect.ownKeys(o).map((k) => [k, Reflect.getOwnPropertyDescriptor(o, k)])]);
}

export function sameSnapshot(a, b) {
  if (a.length !== b.length) return false;
  return a.every(([o, ext, proto, props], i) => {
    const [o2, ext2, proto2, props2] = b[i];
    return o === o2 && ext === ext2 && proto === proto2 && props.length === props2.length && props.every(([k, d], j) => {
      const [k2, d2] = props2[j];
      return Object.is(k, k2) && ["value", "get", "set", "writable", "enumerable", "configurable"].every((f) => Object.is(d[f], d2[f]));
    });
  });
}

// The legacy RegExp statics, which hold the last match's text outside any
// property a snapshot can compare.
const STATICS = ["input", "lastMatch", "lastParen", "leftContext", "rightContext", "$1", "$2", "$3", "$4", "$5", "$6", "$7", "$8", "$9"];
export const regExpStatics = (ctors) => ctors.map((R) => STATICS.map((k) => R[k]));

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
      for (const v of inner.result) {
        kept.push({ scope: entry.value.description, name: v.name, type: v.value?.type, value: v.value?.value,
          unserializable: v.value?.unserializableValue, description: v.value?.description });
      }
    }
  } finally {
    delete globalThis.__sporeProbe;
    session.disconnect();
  }
  return kept;
}
