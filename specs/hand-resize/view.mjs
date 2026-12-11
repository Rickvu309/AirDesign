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
}

const fill = (f) => (f === 7 ? "the agent's fill" : `the drawing ${String(f)}`)

const label = (t) => (t === 99 ? "the label typed by hand" : `the label prints ${String(t)}`)

export const state = (v) =>
  `size ${v.z === 1 ? "set by hand" : "as placed"}${v.zm ? ", marked" : ""}; data ${v.d}; ${fill(v.f)}${v.m ? ", marked" : ""}; ${label(v.t)}; ${v.linked ? "linked" : "unlinked"}; person ${v.a}, label ${v.l}, agent ${v.run}${v.saved ? "" : "; the save refused the resize"}`

export const step = (action) => steps[action] ?? null

export const title =
  "A person types over a printed number and resizes a block, which redraws it in the same step, and undoes and redoes both while an agent sets a field and another writer changes the data: the size and its mark agree, the save takes the resize, undo puts the block back, the block stays linked and its numbers follow its data"
