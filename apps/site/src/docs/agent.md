---
title: "Connect your agent to AirDesign"
description: "Connect Claude Code, Codex or any MCP agent to AirDesign so it can make decks and pages, then see its tools and guides."
order: 2
---

# Connect your agent

1. Connect it. The [connect page](/mcp/) has the lines for Claude Code, Codex and Antigravity, and the address for any other MCP agent.
2. Ask it for a deck or a page. It works through the [AirDesign tools](/docs/tools/), and it can undo its own run.
3. It reads the [guides](/docs/tools/#guides) by itself with `airdesign_read_skill`, starting with `air-mode`.

## Decks and pages

Air Deck makes a deck: a story across slides. [Air Page](/docs/page/) makes a page: one message to post or print.

To start a page, your agent calls `createDeck({ product: "page", format })` through `airdesign_execute`. `format` is the size: `"a4"`, `"poster"` (A3), `"square"`, `"portrait"` or `"story"`. For any other size, it sends `size: { w, h }` in pixels in place of `format`.
