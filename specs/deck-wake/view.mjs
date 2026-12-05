const steps = {
  Commit: "an edit lands on the deck, and Postgres notifies the listener if it is listening",
  Deliver: "a notification reaches the listener, which wakes the deck's waiters if it trusts the connection",
  Drop: "the listener's connection drops, losing the notifications on their way, and it connects again",
  Listen: "the new connection runs listen deck",
  Trust: "the listener takes the new connection and wakes every waiter",
  Register: "the tab's catch-up registers its waiter",
  Ready: "the catch-up finds the listener trusted",
  Read: "the catch-up reads the deck",
  Woke: "the parked catch-up was woken and loops",
}

const where = {
  idle: "between loops",
  ready: "waiting for the listener",
  reading: "reading",
  parked: "parked",
  answered: "answered",
}

export const state = (v) =>
  `rev ${v.rev}; the listener is ${v.conn}${v.sent > 0 ? ` with ${v.sent} notifications on their way` : ""}; ` +
  `the catch-up is ${where[v.w]}${v.w === "parked" ? ` after reading rev ${v.seen}` : ""}${v.woken ? ", woken" : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => (v.conn !== "trusted" ? "Reconnecting" : v.w === "parked" ? "Parked" : "Catching up")

export const colors = { Reconnecting: "red", Parked: "orange", "Catching up": "blue" }

export const title =
  "A held catch-up is woken for every edit that lands while it reads or while the listener reconnects"
