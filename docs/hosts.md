# Hosts

What each agent host gives the model from one MCP tool answer, measured with `tooling/deploy/host-probe.mjs`. The probe has two tools. `slide_picture` answers a red picture and a text block, with `structuredContent` beside them, and `slide_note` answers a text block alone. Each part holds a word no other part holds, so the model's answer shows which parts reached it.

| Host                | Measured     | Image | Text beside structuredContent | structuredContent | Text alone |
| ------------------- | ------------ | ----- | ----------------------------- | ----------------- | ---------- |
| Claude Code 2.1.332 | 2026-11-27   | yes   | no                            | yes               | yes        |
| claude.ai           | not measured |       |                               |                   |            |
| Gemini app          | not measured |       |                               |                   |            |

`node tooling/deploy/host-probe.mjs` measures Claude Code and rewrites its row. For claude.ai and the Gemini app, which reach a server only through a person's account, `node tooling/deploy/host-probe.mjs serve` prints the tunnel command and the prompt: add the tunnel address with `/mcp` as a custom connector, send the prompt in a new chat, and fill the row. Image is yes when the colour is red; each other column is yes when its marker word is in the answer. If the Gemini app refuses the probe because it has no sign-in, leave its row as not measured and write why.

## What a view can do

`tooling/deploy/view-probe.mjs` is an MCP server with one small view. The view measures the chat app it opens in: the inline and larger sizes, what `ui/message` does, whether what the view shares reaches the model, whether WebAssembly runs, how long a held tool call lasts, how large an answer may be, and what a reload keeps. Each time the view opens it saves one visit under a new id, so a reload or a second device adds a visit and changes none.

It runs as a Cloudflare Worker with no sign-in and holds nothing of AirDesign's. The `KEY` secret is part of its address, and any other address answers 404.

1. From `tooling/deploy`, run `wrangler deploy --config view-probe.wrangler.jsonc`, then `wrangler secret put KEY --config view-probe.wrangler.jsonc` with a random value.
2. Add `https://<worker address>/<KEY>/mcp` to the chat app as a custom connector with no sign-in.
3. In a new chat, send "Run the AirDesign view probe" and follow the view. When it says everything is saved, reload the page.
4. Open the same chat in the desktop app and on a phone.
5. Read `https://<worker address>/<KEY>/results`. A visit's `spoken` words that a `heard` entry of the same run repeats are the ones that reached the model.
6. Delete the Worker and its KV namespace.
