const steps = {
  Resize: "a person resizes the block, which redraws it for its new size in the same step",
  Undo: "the person presses Ctrl+Z",
  Redo: "the person presses Ctrl+Shift+Z",
  AgentSets: "an agent run sets the fill by hand",
  RunUndo: "the agent's run is undone",
  DataChange: "another writer changes the block's data",
}

const fill = (f) => (f === 7 ? "the agent's fill" : `the drawing ${String(f)}`)

export const state = (v) =>
  `size ${v.z === 1 ? "set by hand" : "as placed"}${v.zm ? ", marked" : ""}; data ${v.d}; ${fill(v.f)}${v.m ? ", marked" : ""}; person ${v.a}, agent ${v.run}${v.saved ? "" : "; the save refused the resize"}`

export const step = (action) => steps[action] ?? null

export const title =
  "A person resizes a block, which redraws it in the same step, and undoes and redoes it while an agent sets a field and another writer changes the data: the size and its mark agree, the save takes the resize, and undo puts the block back"
