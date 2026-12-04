# A chat host finds the MCP App view through the tool metadata the connector advertises

The `chat-deck-view` journey (`.agents/skills/verify-airdesign/journeys/chat-deck-view.mjs`, run by `tests/journeys/journeys.spec.ts`) checks the server's MCP App capability, follows the view URI that `tools/list` advertises, and renders the answer of List decks in that view.
