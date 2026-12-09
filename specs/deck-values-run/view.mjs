const steps = {
  RunOne: "an agent's run sets the deck's own value, with no tab open",
  RunTwo: "a second agent run sets the same name to another value",
  UndoRunOne: "airdesign_undo_run undoes the first run",
  UndoRunTwo: "airdesign_undo_run undoes the second run",
  Clear: "a person presses Clear under the theme picker",
  UndoClear: "the person presses Ctrl+Z on Clear",
  Switch: "a person switches the theme",
  Resize: "a third agent changes the slide size",
}

const own = (value) => (value === 0 ? "none" : String(value))

export const state = (v) =>
  `style ${v.s}, size ${v.z}, own value ${own(v.v)} by ${v.vBy}; fields ${v.f1}, ${v.f3}; ` +
  `run 1 ${v.r1}, run 2 ${v.r2}, clear ${v.p}, look ${v.look}`

export const step = (action) => steps[action] ?? null

export const title =
  "Agents' runs set a deck's own value with no tab open, a person clears it and switches the look, and undo of a run or a clear: every bound field shows the look the server holds after every change"
