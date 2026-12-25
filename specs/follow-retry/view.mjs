const steps = {
  Push: "the person makes an edit, which the tab keeps and starts sending",
  Answer: "the server answers the follow loop's read, and the loop asks for a send if the edit is kept",
  Other: "another tab's edit lands and answers a held read, and the loop asks for a send if the edit is kept",
  Refuse: "the server refuses the follow loop's read, and the loop pauses",
  Lose: "the follow loop's read is lost, and the loop pauses",
  Resume: "the pause ends, and the loop reads without being held",
  Taken: "the server takes the edit",
  Over: "the server ends a held read that found nothing, and the loop asks for a send if the edit is kept",
  DieUnheard: "the connection dies with no word, and no request on it reaches the server",
  DieTaken: "the server takes the edit, and the connection dies with no word before the tab hears",
  GiveUpRead: "the tab gives up a read that went unanswered, and the loop pauses",
  GiveUpSend: "the tab gives up a send that went unanswered, and wakes the loop unless it was asked to send again",
  Failed: "the send is lost, and the tab wakes the follow loop unless it was asked to send again",
}

const loop = { asking: "reading", held: "holding a read", paused: "paused" }

export const title = "A kept edit is sent again by the follow loop with nothing more from the person"

export const state = (v) =>
  `${v.q === 1 ? "edit kept" : v.pushed ? "edit taken" : "no edit"}; ` +
  `send ${v.s}${v.sendQuiet ? " into a dead connection" : ""}${v.again ? " and asked again" : ""}; ` +
  `follow loop ${loop[v.f]}${v.readQuiet ? " on a dead connection" : ""}${v.took ? "; the server has the edit" : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => (v.q === 1 ? "Kept" : "Settled")

export const colors = { Kept: "orange", Settled: "blue" }
