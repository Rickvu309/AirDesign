const steps = {
  DeleteK: "the person deletes card K",
  DeleteF: "the person deletes frame F",
  OtherEdit: "another tab edits some other layer",
  Tick: "time passes, and more of the edits are older than 7 days",
  Remove: "the hourly removal takes each old deleted layer with the layers inside it",
  Press: "the person presses Ctrl+Z, which queues the edit that puts the top step's layer back",
  Read: "the server reads the deck for that edit",
  Write: "the server writes that edit, if nothing landed since its read",
}

const where = { S: "on the slide", F: "in F", none: "deleted" }

export const state = (v) =>
  `F is ${where[v.fP]}, K is ${where[v.kP]}; ${v.rowF ? "" : "F's row is removed; "}${v.rowK ? "" : "K's row is removed; "}` +
  `edits up to ${v.old} are older than 7 days, ${v.removals} removals` +
  `${v.q === "none" ? "" : `; the undo of ${v.top} is ${v.q}${v.stale ? " and overtaken" : ""}`}` +
  `${v.told === "none" ? "" : `; the last undo was ${v.told}`}`

export const step = (action) => steps[action] ?? null

export const group = (v) => {
  if (v.q !== "none" || v.told !== "none") return "Undoing"
  if (v.top !== "none") return "Deleted"
  return "Opened"
}

export const colors = { Opened: "blue", Deleted: "red", Undoing: "orange" }

export const title =
  "Removing deleted layers older than 7 days never leaves an undo bringing back a frame without the layers inside it"
