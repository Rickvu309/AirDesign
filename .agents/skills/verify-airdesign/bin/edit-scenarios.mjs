export const scenarios = [
  {
    name: "type",
    steps: [
      ["a", "type"],
      ["b", "type"],
    ],
  },
  {
    name: "move then undo and redo",
    steps: [
      ["a", "move"],
      ["a", "undo"],
      ["b", "move"],
      ["a", "redo"],
    ],
  },
  {
    name: "delete then undo",
    steps: [
      ["a", "delete"],
      ["b", "move"],
      ["a", "undo"],
    ],
  },
  {
    name: "offline undo while another tab moves",
    steps: [
      ["a", "offline"],
      ["a", "move"],
      ["a", "undo"],
      ["b", "move"],
      ["a", "online"],
    ],
  },
  {
    name: "agent run and its undo",
    steps: [
      ["agent", "rename"],
      ["a", "type"],
      ["agent", "undo"],
    ],
  },
  {
    name: "agent run undone from the tab",
    steps: [
      ["agent", "rename"],
      ["a", "undoRun"],
    ],
  },
  {
    name: "agent run undone twice right after a reload from a kept copy",
    steps: [
      ["a", "offline"],
      ["agent", "rename"],
      ["a", "reload"],
      ["a", "online"],
      ["a", "undoRun"],
      ["a", "undoRun"],
    ],
  },
  {
    name: "style switch then undo",
    steps: [
      ["a", "style"],
      ["b", "move"],
      ["a", "undo"],
    ],
  },
  {
    name: "undo of a delete after a style switch",
    steps: [
      ["a", "deleteFrame"],
      ["b", "style", 1],
      ["a", "undo"],
    ],
    expect: [{ node: "frame", bound: "radius" }],
  },
  {
    name: "block redraw then undo",
    steps: [
      ["a", "paste"],
      ["a", "redraw"],
      ["agent", "opacity"],
      ["a", "undo"],
    ],
  },
  {
    name: "block redraw adds a layer then undo",
    steps: [
      ["a", "paste"],
      ["a", "redraw", 1],
      ["agent", "opacity"],
      ["a", "undo"],
    ],
  },
  {
    name: "offline then back",
    steps: [
      ["a", "offline"],
      ["a", "type"],
      ["a", "move"],
      ["b", "delete"],
      ["a", "online"],
    ],
  },
  {
    name: "reload with edits waiting",
    steps: [
      ["a", "offline"],
      ["a", "type"],
      ["a", "move"],
      ["a", "reload"],
    ],
  },
  {
    name: "reload with an undo waiting",
    steps: [
      ["a", "offline"],
      ["a", "move"],
      ["a", "undo"],
      ["b", "move"],
      ["a", "reload"],
    ],
  },
  {
    name: "reload while an edit is in flight",
    steps: [
      ["a", "move"],
      ["a", "undo"],
      ["a", "reloadMidSend"],
    ],
  },
  {
    name: "reload after a waiting undo's own edit landed",
    steps: [
      ["a", "paste"],
      ["a", "sendsOff"],
      ["a", "detachChild"],
      ["a", "undo"],
      ["agent", "redraw"],
      ["a", "catchUp"],
      ["a", "sendOne"],
      ["a", "reload"],
    ],
  },
  {
    name: "reworked undo of a bound delete keeps the style link",
    steps: [
      ["a", "deleteFrame"],
      ["b", "style", 1],
      ["a", "catchUp"],
      ["a", "offline"],
      ["a", "undo"],
      ["b", "move"],
      ["a", "online"],
    ],
    expect: [{ node: "frame", bound: "radius" }],
  },
  {
    name: "a heal in flight while the person sets the same field",
    steps: [
      ["a", "offline"],
      ["a", "style", 1],
      ["b", "bindRadius"],
      ["a", "sendOne"],
      ["b", "setRadius"],
      ["a", "online"],
    ],
  },
  {
    name: "a block resized by hand, undone, redone and undone again while another tab redraws it",
    steps: [
      ["a", "paste"],
      ["a", "sync"],
      ["b", "catchUp"],
      ["a", "resizeBlock"],
      ["a", "sync"],
      ["b", "catchUp"],
      ["a", "undo"],
      ["a", "redo"],
      ["b", "redraw"],
      ["a", "undo"],
    ],
  },
  {
    name: "a recolour by hand through redraws, its undo and its redo",
    steps: [
      ["a", "paste"],
      ["a", "sync"],
      ["b", "catchUp"],
      ["b", "recolour"],
      ["agent", "redraw"],
      ["a", "redraw"],
      ["b", "undo"],
      ["b", "redo"],
      ["a", "redraw"],
    ],
    expect: [{ kept: "fills" }],
  },
  {
    name: "an undo waiting while another tab edits inside the same block",
    steps: [
      ["a", "paste"],
      ["a", "redraw"],
      ["a", "sendsOff"],
      ["a", "undo"],
      ["b", "detachChild"],
      ["a", "online"],
    ],
  },
  {
    name: "an agent sets a deck value while a tab's style switch waits, then the tab reloads",
    steps: [
      ["a", "offline"],
      ["a", "style", 1],
      ["agent", "values"],
      ["a", "reload"],
    ],
    expect: [{ node: "frame", bound: "radius", follows: "radius" }],
  },
  {
    name: "an agent run undone from the tab while another run writes elsewhere before every send",
    steps: [
      ["agent", "rename"],
      ["a", "sendsOff"],
      ["a", "undoRun"],
      ["agent", "nudge"],
      ["a", "sendOne"],
      ["agent", "nudge"],
      ["a", "sendOne"],
      ["agent", "nudge"],
      ["a", "sendOne"],
      ["agent", "nudge"],
      ["a", "sendOne"],
      ["a", "online"],
    ],
    expect: [{ undone: "run-0" }],
  },
  {
    name: "a block's data change undone after another tab dimmed it and undid that",
    steps: [
      ["a", "paste"],
      ["a", "redraw"],
      ["b", "catchUp"],
      ["b", "dim"],
      ["b", "undo"],
      ["a", "catchUp"],
      ["a", "undo"],
    ],
    expect: [{ linked: true }],
  },
  {
    name: "an agent resizes the whole of a block placed with no box",
    steps: [
      ["a", "paste"],
      ["agent", "resize"],
      ["a", "catchUp"],
      ["b", "catchUp"],
    ],
    expect: [{ linked: true }],
  },
]
