# Hosts

What each agent host gives the model from one MCP tool answer, measured with `tooling/deploy/host-probe.mjs`. The probe has two tools. `slide_picture` answers a red picture and a text block, with `structuredContent` beside them, and `slide_note` answers a text block alone. Each part holds a word no other part holds, so the model's answer shows which parts reached it.

| Host                | Measured     | Image | Text beside structuredContent | structuredContent | Text alone |
| ------------------- | ------------ | ----- | ----------------------------- | ----------------- | ---------- |
| Claude Code 2.1.332 | 2026-11-27   | yes   | no                            | yes               | yes        |
| claude.ai           | not measured |       |                               |                   |            |
| Gemini app          | not measured |       |                               |                   |            |

`node tooling/deploy/host-probe.mjs` measures Claude Code and rewrites its row. For claude.ai and the Gemini app, which reach a server only through a person's account, `node tooling/deploy/host-probe.mjs serve` prints the tunnel command and the prompt: add the tunnel address with `/mcp` as a custom connector, send the prompt in a new chat, and fill the row. Image is yes when the colour is red; each other column is yes when its marker word is in the answer. If the Gemini app refuses the probe because it has no sign-in, leave its row as not measured and write why.
