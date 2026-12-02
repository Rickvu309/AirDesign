const undo = {
  pending: "undo waiting",
  stale: "undo must catch up",
  discarded: "calendar removed",
  "per-layer": "untouched sibling removed",
}

const edit = { pending: "cell edit waiting", saved: "edited cell saved", refused: "cell edit refused with notice" }

export const state = (v) => `${undo[v.undo]}, ${edit[v.edit]}`
export const step = (action) =>
  ({
    SyncUndo: "the compact undo reaches the server",
    SyncCell: "the cell edit reaches the server",
    UndoLayers: "undo the untouched layers",
  })[action] ?? null
export const title = "A calendar undo races a cell edit"
