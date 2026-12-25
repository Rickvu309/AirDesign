const steps = {
  AgentLands: "an agent's edit reaches the server",
  PersonLands: "the person's edit reaches the server",
  CatchUpA: "tab A catches up and starts to save",
  CatchUpB: "tab B catches up and starts to save",
  CommitA: "the device commits tab A's save",
  CommitB: "the device commits tab B's save",
  ReopenA: "tab A reloads from the device",
  ReopenB: "tab B reloads from the device",
}

export const title =
  "Two tabs keep one copy of a deck on the device: always one revision, never an older one, no edit lost"

const saving = (at) => (at > 0 ? `, saving ${String(at)}` : "")

export const state = (v) =>
  `server ${v.log.length === 0 ? "empty" : v.log.join(",")}; tab A at ${String(v.a)}${saving(v.wa)}, ` +
  `tab B at ${String(v.b)}${saving(v.wb)}; copy at ${String(v.rev)}, X from ${String(v.x)}, Y from ${String(v.y)}` +
  `${v.row ? ", the person's edit unsent" : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => (v.rev === v.log.length ? "Current" : "Behind")

export const colors = { Current: "blue", Behind: "orange" }
