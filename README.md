# AirDesign

AirDesign is a deck design app for people and their agents. You design slides in the editor, and your agent edits the same deck through MCP or through Aira, the agent inside the app.

It is for people who make slides with an AI agent, such as Claude Code or Codex, and want to see and change every slide the agent makes.

![The AirDesign editor with a revenue chart on a slide, beside Aira's chat that made it](docs/images/editor-and-aira.png)

- **Try it:** [studio.airdesign.app](https://studio.airdesign.app), sign in with your email.
- **Connect your agent:** [airdesign.app/mcp](https://airdesign.app/mcp) has the one or two lines for Claude Code, Codex and Antigravity. Any other agent adds `https://studio.airdesign.app/mcp` as a remote MCP server and signs in with your browser. There is no API key.
- **Docs:** [airdesign.app/llms.txt](https://airdesign.app/llms.txt). Once connected, your agent reads the rest from the server's own guides.

## What it can do today

- About 250 blocks, from column charts and waterfalls to process flows and system maps. Each is built from ordinary layers you can still edit.
- A 3D figure block that shows a real machine as named parts.
- Export to PDF, PNG and PowerPoint.
- Present mode, and a present link that someone can open without an account.
- Undo of an agent's whole run, from the chat or by the agent itself.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a security fault, see [SECURITY.md](SECURITY.md).
