# Doom knows geometry, the edit format and its guards; it never knows a host, words for a reader, or taste

`tooling/boundaries/doom-never-knows.mjs` blocks these in `packages/doom/src` outside tests, held at a zero per-file ceiling in `tooling/boundaries/doom-never-knows.json`.

- host: a name for an agent, MCP, tool, answer, prompt or hint, and any `note` field.
- words: a string of three or more space-separated words; a code with no space is not words. Doom answers with codes and numbers.
- taste: a colour, a title-case word, design values, a placement share, a rule for a named text style, or a slide start: a name or string with `slideStart`, `titleSlide` or `titleOnly` in it. The starts live in `packages/taste/src/templates`; Doom compiles the intents a start hands it and never knows which start it is.

`tooling/boundaries/doom-never-knows.test.mjs` holds each kind and its exceptions.
