---
name: choose-style
{{deck}}
description: "Run when choosing a deck's look."
{{page}}
description: "Run when choosing a page's look."
{{end}}
---

# Choose the look

{{deck}}
1. A template the person names keeps its own theme and size; use `from-template`. A deck being redesigned keeps its theme.
{{page}}
1. A page being changed keeps its colours and fonts unless the request is about them.
{{end}}
{{deck}}
2. A new deck starts in House. Its colours and fonts are yours to choose for this sender and reader.
{{page}}
2. A new page starts in House. Its colours and fonts are yours to choose for this sender and reader.
{{end}}
3. Set them with `variables({ colors: { accent1 }, fonts: { heading, body } })` in `execute`. A client's colour comes from its logo with `colors: { accent1: "brand:<domain>" }`.
{{deck}}
4. Keep `accent1` at 3:1 against the background for marks and 4.5:1 for words, and clear of the gain green and the loss red. Use one font family, a serif title over a sans body, or a pair from `looks({ query })`, whose `font-pair` advisory you may keep. The answer says when a choice breaks one of these, and how to fix it.
{{page}}
4. Keep `accent1` at 3:1 against both `background` and `background2` for marks and 4.5:1 for words. A display face with character carries the big words, over one plain family for the rest. The `font-pair` and `brand-hue` advisories speak for decks: weigh them, and keep a pairing or a colour that is on purpose.
{{end}}
