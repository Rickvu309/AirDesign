const steps = {
  Send: "tab A's set by hand reaches the server with its mark, perhaps replayed after being offline",
  Undo: "A presses Ctrl+Z",
  Redo: "A presses Ctrl+Shift+Z",
  AgentSets: "an agent run sets the field",
  RunUndo: "the agent's run is undone",
  HoldSwitch: "tab B works out a style switch from what it sees",
  SendSwitch: "B's style switch reaches the server",
  Release: "an agent releases the marked field back to the block",
  ReleaseUndo: "the agent's release is undone",
}

const shown = (f) => (f === 5 ? "A's value" : f === 7 ? "the agent's value" : `style ${String(f - 10)}'s drawing`)

export const state = (v) =>
  `style ${v.s}; the field shows ${shown(v.f)}${v.m ? ", marked" : ""}; A ${v.a}, agent ${v.run}, B ${v.b}`

export const step = (action) => steps[action] ?? null

export const title =
  "A field set by hand in one tab or by an agent, undone and redone, while another tab holds a style switch: a marked field keeps its value, an unmarked one shows the drawing, and the mark always agrees with the field"
