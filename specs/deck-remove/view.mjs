const block = {
  deck: "block 1 on the deck",
  deleted: "block 1 deleted, undo can bring it back",
  gone: "block 1 removed for good",
}
const r = {
  idle: "R has no removal waiting",
  remove: "R's removal waiting to send",
  removed: "R's removal landed",
  undone: "R's removal undone",
}
const q = {
  idle: "Q has no removal waiting",
  remove: "Q's removal waiting to send",
  removed: "Q's removal landed",
  undone: "Q's removal undone",
}
const p = { idle: "P has placed nothing", place: "P's place waiting to send", sent: "P's place landed" }
const placed = (v) =>
  v.placed === 0 ? "no block 2" : v.placed === 99 ? "block 2 plain" : `block 2 at v${String(v.placed)}`
const held = (v) =>
  String(v.defs)
    .replace(/[{}\s]/g, "")
    .split(",")
    .filter(Boolean)

export const state = (v) =>
  `${block[v.b1]}, ${placed(v)}, deck holds ${held(v).length === 0 ? "nothing" : `v${held(v).join(", v")}`}; ${r[v.r]}; ${q[v.q]}; ${p[v.p]}${v.s === "saved" ? `; S saved v${String(v.sV)}` : ""}`
export const step = (action) =>
  ({
    Delete: "a person deletes block 1",
    Restore: "the person undoes the delete",
    Purge: "seven days on, block 1's layers are removed for good",
    RemoveR: "agent R removes the name, no layer on the deck using it",
    SendRemove: "R's removal reaches the server",
    UndoR: "R undoes its removal",
    PlaceP: "tab P copies block 1 and places it, offline",
    SendPlace: "P's place reaches the server",
    SaveS: "agent S saves the name again",
    RemoveQ: "agent Q removes the name at the same time",
    SendQ: "Q's removal reaches the server",
    UndoQ: "Q undoes its removal",
  })[action] ?? null
export const title =
  "An agent removes a saved block while its last layer is deleted, a tab places a copy offline, and the name is saved again"
