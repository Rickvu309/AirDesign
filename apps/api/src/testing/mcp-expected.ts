export const sessionRefusal = { ok: false, refusal: "session" }
export const toolLimit = "Three hundred tool calls in five minutes. The next tool call can run in 300 seconds."
export const toolLimited = { ok: false, refusal: "rate", note: toolLimit }
export const storeFailure = { ok: false, refusal: "store" }
export const deckLimit = "Five files in one minute. The next file can open in 60 seconds."
