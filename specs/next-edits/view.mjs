const steps = {
  Online: "the tab can send again and asks the server to land its first waiting edit",
  Land: "the server takes the request's next edit in order: it lands it, knows it already, or refuses it and stops",
  Hear: "the tab hears the answer and sends what still waits",
  CatchUp: "the tab catches up with the server",
  Other: "another person changes the title's words",
  GiveUp: "the connection is lost, and the server goes on landing the request without the tab",
  Restart: "the server restarts halfway through the request",
  GhostLand: "the server lands the next edit of the request the tab gave up on",
  RollBack: "the server is rolled back to code that takes one edit in a request",
}

const list = (value) => (Array.isArray(value) ? value : [...String(value).matchAll(/\d+/gu)].map(([each]) => each))

const named = (value) => {
  const edits = list(value).map((each) => (Number(each) === 4 ? "theirs" : String(each)))
  return edits.length === 0 ? "nothing" : edits.join(", ")
}

const answer = (v) => (v.reply === 0 ? "" : v.reply === -1 ? ", refused" : ", answered")

export const title = "Waiting edits sent together land once, in order, and only an edit refused alone is dropped"

export const state = (v) =>
  `the server holds ${named(v.log)}; the request holds ${named(v.sent)}, ${named(v.rest)} still to land${answer(v)}` +
  `${list(v.ghost).length > 0 ? `; ${named(v.ghost)} landing without the tab` : ""}` +
  `${list(v.told).length > 0 ? `; ${named(v.told)} refused and told` : ""}` +
  `${v.old ? "; an older server" : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => (list(v.told).length > 0 ? "Told" : v.cuts > 0 ? "Connection lost" : "Unbroken")

export const colors = { Unbroken: "blue", "Connection lost": "orange", Told: "red" }
