const undo = {
  pending: "undo waiting",
  stale: "undo must catch up",
  discarded: "calendar removed",
  "per-layer": "untouched sibling removed",
}

const edit = { pending: "cell edit waiting", saved: "edited cell saved", refused: "cell edit refused with notice" }

export const state = (v) =>
  `${undo[v.undo]}, ${edit[v.edit]}${v.detached ? ", block detached" : ""}${v.guarded ? ", run guards the block" : ""}`
export const step = (action) =>
  ({
    SyncUndo: "the compact undo reaches the server",
    SyncCell: "the cell text reaches the server",
    RenameCell: "the second tab renames the cell and detaches the block",
    UndoLayers: "undo the untouched layers",
  })[action] ?? null
export const title = "A calendar undo races a cell edit and detach"
