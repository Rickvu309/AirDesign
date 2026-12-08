const a = {
  idle: "A has no replace waiting",
  replace: "A's replace waiting to send",
  replaced: "A's replace landed",
  undo: "A's undo waiting to send",
  undone: "A's undo landed",
}
const b = { idle: "B has no title change waiting", prop: "B's title change waiting to send", done: "B's title landed" }

export const state = (v) =>
  `block at v${String(v.ver)} titled ${v.title}, deck holds v${[...v.defs].join(", v")}; ${a[v.a]}; ${b[v.b]}`
export const step = (action) =>
  ({
    ReplaceDefinition: "tab A adds deck/card@2 and redraws the block from it",
    SendReplace: "A's replace reaches the server",
    ChangeTitle: "tab B changes the block's title",
    SendTitle: "B's title change reaches the server",
    UndoReplace: "A undoes the replace",
    SendUndo: "A's undo reaches the server",
  })[action] ?? null
export const title = "One tab replaces a definition while another changes a prop of a block drawn from it"
