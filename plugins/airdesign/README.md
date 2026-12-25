# AirDesign skills

The guides an agent reads to design decks with AirDesign, packed as an agent plugin. They are the same guides the AirDesign MCP server serves, so your agent knows them before it connects. The server also serves the guides for pages. In Claude Code the plugin also adds the AirDesign MCP server.

Version 0.1.0, the same as AirDesign's.

## Install

Claude Code:

```sh
claude plugin marketplace add Rickvu309/AirDesign && claude plugin install airdesign@airdesign
```

Codex:

```sh
codex plugin marketplace add Rickvu309/AirDesign && codex plugin add airdesign@airdesign
```

Codex takes the skills from the plugin. Connect it to the server too, with the line for Codex on [airdesign.app/mcp](https://airdesign.app/mcp). Any other agent can copy the `skills` folder where it reads skills, and add `https://studio.airdesign.app/mcp` as a remote MCP server.

## Licence

MIT, in [LICENSE](LICENSE). This folder is written from the guides in `packages/taste/files` by `pnpm regen`; change the guides there.
