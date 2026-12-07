# AirDesign verification map

Driving commands are in `../SKILL.md`; `V` is `.agents/skills/verify-airdesign/bin/verify-airdesign.mjs`, run from the repo root. `pnpm test:journeys` runs every journey through `tests/journeys/journeys.spec.ts`.

## Rules

- The app paints before the network. After a UI action, wait for the server copy with `expect.poll` on `doomRoutes.open` or `deckRoutes.list` before you call it saved.
- Every feature that changes data proves it through a second view: the server copy, Home after a reload, or Trash.
- When an entry point is not reachable in this stack, report it as not verified with the reason. Do not report it as verified through another path.
- A seam no journey covers is driven with a scratch journey, `$V journey <run> ~/tmp/<name>.mjs`. Pin a fault it finds as a `test.fail` in the nearest browser spec.

## Features

- [Add a picture](./picture-add.md)
- [Add a text layer and delete a layer](./element-edits.md)
- [Add, duplicate, move and delete slides](./slide-commands.md)
- [Agent recipes and kit pieces](./agent-recipes.md)
- [Ask Aira in the Agent panel](./aira-panel.md): `aira-attachments`, `aira-chat-context`, `aira-panel`, `aira-resume`, `aira-review`, `aira-run-views`, `aira-unplanned-check`
- [Ask Aira through the server](./aira-turn.md): `aira-panel`
- [Auto layout frames](./auto-layout-frame.md)
- [Bring an element forward or send it backward](./element-order.md)
- [Connected agents](./connected-agents.md): `connected-agents`, `consulting-mcp`, `execute-agent`
- [Connectors and diagrams](./connector-diagram.md)
- [Deck list and Trash](./deck-list-trash.md): `deck-list-trash`
- [Deck names, search and All decks](./deck-names.md): `deck-list-trash`
- [Deck view](./deck-view.md): `chat-deck-view`, `deck-view`, `mobile-deck-view`
- [Delete account](./delete-account.md)
- [Export a PDF](./export-pdf.md)
- [Export a PowerPoint file](./export-pptx.md)
- [Grid view](./grid-view.md)
- [Group and ungroup elements](./group-elements.md)
- [Insert a shape](./shape-insert.md)
- [Keep edits on the device and paint from it](./keep-typed-text.md)
- [Landing page on a phone](./landing-page.md): `landing-pages`
- [Mask layers](./layer-masks.md)
- [Move and resize an element](./move-resize.md)
- [Select layers on a slide](./canvas-select.md)
- [Send feedback](./send-feedback.md): `send-feedback`
- [Set a slide's background](./slide-background.md)
- [Set an element's design from the Design panel](./design-panel.md)
- [Sign in](./sign-in.md): `account-name`, `sign-in-mail`, `sign-in-pages`
- [Slide paint](./slide-paint.md): `path-paint`, `path-seams`
- [Slide size](./slide-size.md): `slide-size`
- [Speaker notes](./speaker-notes.md)
- [Start a deck and edit its text](./open-edit-save.md)
- [Undo and redo the person's edits](./person-undo.md): `calendar-undo`
- [Usage page](./usage-page.md): `usage-page`
- [Zoom and pan the slide](./navigate-zoom-pan.md)
