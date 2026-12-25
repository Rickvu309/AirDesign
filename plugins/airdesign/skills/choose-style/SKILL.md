---
name: choose-style
description: "Run when choosing a deck's look."
---

# Choose the look

1. A template the person names keeps its own theme and size; use `from-template`. A deck being redesigned keeps its theme.
2. A new deck starts in House. Its colours and fonts are yours to choose for this sender and reader.
3. Set them with `variables({ colors: { accent1 }, fonts: { heading, body } })` in `execute`. A client's colour comes from its logo with `colors: { accent1: "brand:<domain>" }`.
4. Keep `accent1` at 3:1 against the background for marks and 4.5:1 for words, and clear of the gain green and the loss red. Use one font family, a serif title over a sans body, or a pair from `looks({ query })`, whose `font-pair` advisory you may keep. The answer says when a choice breaks one of these, and how to fix it.
