const steps = {
  Resize: "a person resizes the block, which redraws it for its new size in the same step",
  Undo: "the person presses Ctrl+Z",
  Redo: "the person presses Ctrl+Shift+Z",
  AgentSets: "an agent run sets the fill by hand",
  RunUndo: "the agent's run is undone",
  DataChange: "another writer changes the block's data",
  Retype: "the person types over a printed number",
  UndoRetype: "the person presses Ctrl+Z on the typed number",
  RedoRetype: "the person presses Ctrl+Shift+Z on the typed number",
  Detach: "another tab rounds the block's corners, which unlinks it",
  UndoDetach: "the other tab presses Ctrl+Z on the corners",
}

const fill = (f) => (f === 7 ? "the agent's fill" : `the drawing ${String(f)}`)

const label = (t) => (t === 99 ? "the label typed by hand" : `the label prints ${String(t)}`)

export const state = (v) =>
  `size ${v.z === 1 ? "set by hand" : "as placed"}${v.zm ? ", marked" : ""}; data ${v.d}; ${fill(v.f)}${v.m ? ", marked" : ""}; ${label(v.t)}; ${v.r ? "corners rounded, " : ""}${v.linked ? "linked" : "unlinked"}${v.stuck ? ", kept unlinked for a value set by hand" : ""}; person ${v.a}, label ${v.l}, agent ${v.run}${v.saved ? "" : "; the save refused the resize"}`

export const step = (action) => steps[action] ?? null

export const title =
  "A person types over a printed number and resizes a block, which redraws it in the same step, and undoes and redoes both while an agent sets a field, another writer changes the data and another tab unlinks the block and undoes that: the size and its mark agree, the save takes the resize, undo puts the block back, the block is linked exactly while nothing that unlinks it holds, and its numbers follow its data"
