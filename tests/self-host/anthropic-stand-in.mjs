import { createServer } from "node:http"

const slideCall = "toolu_walk_add_slide"
const port = Number(process.argv[2] ?? 8080)
const outputTokens = Number(process.argv[3] ?? 10)

function said(body) {
  return JSON.stringify((body.messages ?? []).at(-1) ?? {}).includes(slideCall)
}

function systemText(body) {
  return typeof body.system === "string" ? body.system : JSON.stringify(body.system ?? "")
}

function deckOf(body) {
  return /The deck for this conversation is ([^\s.]+)\./.exec(JSON.stringify((body.messages ?? [])[0] ?? {}))?.[1]
}

function reply(body) {
  if (/slide reviewer/.test(systemText(body))) return { blocks: [{ type: "text", text: "{}" }], stop: "end_turn" }
  const deck = deckOf(body)
  if (said(body) || deck === undefined)
    return { blocks: [{ type: "text", text: "I added a slide at the end of the deck." }], stop: "end_turn" }
  return {
    blocks: [
      { type: "text", text: "I will add a slide." },
      {
        type: "tool_use",
        id: slideCall,
        name: "airdesign_execute",
        input: { deck, script: 'insert({ kind: "slide" })' },
      },
    ],
    stop: "tool_use",
  }
}

const usage = {
  input_tokens: 10,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
  output_tokens: outputTokens,
}

function streamed(model, { blocks, stop }) {
  const events = [
    {
      type: "message_start",
      message: {
        id: "msg_walk",
        type: "message",
        role: "assistant",
        model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage,
      },
    },
  ]
  blocks.forEach((block, index) => {
    if (block.type === "text") {
      events.push({ type: "content_block_start", index, content_block: { type: "text", text: "" } })
      events.push({ type: "content_block_delta", index, delta: { type: "text_delta", text: block.text } })
    } else {
      events.push({
        type: "content_block_start",
        index,
        content_block: { type: "tool_use", id: block.id, name: block.name, input: {} },
      })
      events.push({
        type: "content_block_delta",
        index,
        delta: { type: "input_json_delta", partial_json: JSON.stringify(block.input) },
      })
    }
    events.push({ type: "content_block_stop", index })
  })
  events.push({ type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage })
  events.push({ type: "message_stop" })
  return events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("")
}

const server = createServer((req, res) => {
  const chunks = []
  req.on("data", (chunk) => chunks.push(chunk))
  req.on("end", () => {
    let body = {}
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"))
    } catch {}
    const key = req.headers["x-api-key"] ?? String(req.headers.authorization ?? "").replace(/^Bearer /, "")
    const answer = req.method === "POST" && req.url?.startsWith("/v1/messages") ? reply(body) : undefined
    process.stdout.write(
      `${JSON.stringify({ path: req.url, key, model: body.model, stream: body.stream === true, answered: answer?.stop ?? "404" })}\n`,
    )
    if (answer === undefined) {
      res.writeHead(404, { "content-type": "application/json" })
      res.end(JSON.stringify({ type: "error", error: { type: "not_found_error", message: "not here" } }))
      return
    }
    if (body.stream === true) {
      res.writeHead(200, { "content-type": "text/event-stream", "request-id": "req_walk" })
      res.end(streamed(body.model, answer))
      return
    }
    res.writeHead(200, { "content-type": "application/json", "request-id": "req_walk" })
    res.end(
      JSON.stringify({
        id: "msg_walk",
        type: "message",
        role: "assistant",
        model: body.model,
        content: answer.blocks,
        stop_reason: answer.stop,
        stop_sequence: null,
        usage,
      }),
    )
  })
})

server.listen(port, "0.0.0.0", () => process.stdout.write(`stand-in listening on ${String(port)}\n`))
