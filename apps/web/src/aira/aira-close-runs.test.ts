import { expect, it } from "vitest"
import { closeRuns } from "./aira-tool-call"

function stopServer(answers: readonly Record<string, unknown>[]) {
  const left = [...answers]
  const sent: Record<string, unknown>[] = []
  const send: typeof fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { id: number; params: { arguments: Record<string, unknown> } }
    sent.push(body.params.arguments)
    const structuredContent = left.shift() ?? { ok: true }
    const result = { content: [{ type: "text", text: JSON.stringify(structuredContent) }], structuredContent }
    return new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: body.id, result })}\n\n`)
  }
  return { send, sent }
}

it("closes a run at turn end even when the first stop shows its open faults", async () => {
  const server = stopServer([{ ok: false, refusal: "sign-off", problems: [{ code: "overlap" }] }, { ok: true }])
  await closeRuns(server.send, "deck-1", ["run-1"], 10)
  expect(server.sent).toEqual([
    { deck: "deck-1", runId: "run-1", accept: expect.any(String) },
    { deck: "deck-1", runId: "run-1", accept: expect.any(String) },
  ])
})

it("sends one stop for a run that closes at once", async () => {
  const server = stopServer([{ ok: true }])
  await closeRuns(server.send, "deck-1", ["run-1"], 10)
  expect(server.sent).toHaveLength(1)
})
