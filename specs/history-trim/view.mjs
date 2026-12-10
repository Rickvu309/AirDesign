const steps = {
  LandPerson: "a person's edit lands, and its save trims the next old edits, at most two",
  LandRun: "an edit of the agent's run lands, and its save trims the next old edits, at most two",
  Tick: "time passes, and more of the edits are older than 7 days",
  ClockBack: "the server's clock goes back",
  Trim: "the backlog command trims the next old edits, at most two, to their marks",
  Catch: "a tab catches up from each cursor it could hold",
  RunRead: "the run is undone or redone, reading its record",
}

const runEdits = (mask) => [1, 2, 3, 4].filter((edit) => Math.floor(mask / 2 ** (edit - 1)) % 2 === 1)

export const state = (v) =>
  `${v.n} edits, the run wrote ${runEdits(v.run).join(" and ") || "none"}; edits up to ${v.old} are older than 7 days; ` +
  `edits up to ${v.tr} are trimmed` +
  `${v.told === "none" ? "" : `; the last read was ${v.told}`}${v.marked ? " and read a mark" : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => {
  if (v.told === "refused") return "Refused"
  if (v.tr > 0) return "Trimmed"
  return "Whole"
}

export const colors = { Whole: "blue", Trimmed: "orange", Refused: "red" }

export const title = "Trimming edits older than 7 days never takes a row a reader still reaches"
