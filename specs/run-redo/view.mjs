const steps = {
  PersonEdits: "the person changes layer A",
  Undo: "the person or the agent undoes the run",
  AckUndo: "the server holds the undo",
  Redo: "the person or the agent redoes the run",
  RedoRefused: "redo names the layer changed since the undo and changes nothing",
  QueueRedo: "an offline tab queues a redo",
  LandRedo: "the queued redo reaches the server",
}

const layer = (value, by) => `${value} by ${by}`

export const state = (v) =>
  `A ${layer(v.a, v.wa)}, B ${layer(v.b, v.wb)}; run ${v.undone ? "undone" : "shown"}${v.said === "changed" ? "; redo refused" : ""}${v.rq === "none" ? "" : `; offline redo ${v.rq}`}${v.acked ? "" : "; undo not yet sent"}`

export const step = (action) => steps[action.replace(/\(.*$/, "")] ?? null

export const group = (v) => (v.undone ? "undone" : "shown")

export const title = "Undo and redo of an outside agent's run keep the person's later edit and land only when exact"
