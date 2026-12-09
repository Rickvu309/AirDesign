const a = {
  idle: "A has no save waiting",
  save: "A's save waiting to send",
  saved: "A's save landed",
  refused: "A's save refused",
  undo: "A's undo waiting to send",
  undone: "A's undo landed",
}
const c = {
  idle: "C has no save waiting",
  save: "C's save waiting",
  saved: "C's save landed",
  refused: "C's save refused",
}
const p = { idle: "P has placed nothing", place: "P's place waiting to send", sent: "P's place landed" }
const placed = (v) =>
  v.placed === 0 ? "no block 2" : v.placed === 99 ? "block 2 plain" : `block 2 at v${String(v.placed)}`

export const state = (v) =>
  `block 1 at v${String(v.ver)}, ${placed(v)}, deck holds v${String(v.defs)
    .replace(/[{}\s]/g, "")
    .split(",")
    .join(", v")}; ${a[v.a]}; ${c[v.c]}; ${p[v.p]}`
export const step = (action) =>
  ({
    SaveA: "agent A saves the next version and redraws every block it sees",
    SendA: "A's save reaches the server",
    SaveC: "agent C saves the same name at the same time",
    SendC: "C's save reaches the server",
    PlaceBlock: "tab P places block 2 from the newest version it sees",
    SendPlace: "P's place reaches the server",
    UndoA: "A undoes its save",
    SendUndo: "A's undo reaches the server",
  })[action] ?? null
export const title =
  "Two agents save one block's definition while tabs change and place blocks drawn from it, and one save is undone"
