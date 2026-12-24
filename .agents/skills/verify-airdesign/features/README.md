# AirDesign verification map

Driving commands are in `../SKILL.md`; `V` is `.agents/skills/verify-airdesign/bin/verify-airdesign.mjs`, run from the repo root. `pnpm test:journeys` runs every journey through `tests/journeys/journeys.spec.ts`.

## Rules

- The app paints before the network. After a UI action, wait for the server copy with `expect.poll` on `doomRoutes.open` or `deckRoutes.list` before you call it saved.
- Every feature that changes data proves it through a second view: the server copy, Home after a reload, or Trash.
- When an entry point is not reachable in this stack, report it as not verified with the reason. Do not report it as verified through another path.
- A seam no journey covers is driven with `$V drive <run> <step>...`, or a scratch journey, `$V journey <run> ~/tmp/<name>.mjs`, when steps cannot say it. Pin a fault it finds as a `test.fail` in the nearest browser spec.

## Features

- [Start a deck and edit its text](./open-edit-save.md)
- [Deck list and Trash](./deck-list-trash.md): `deck-list-trash`
- [Deck view](./deck-view.md): `chat-deck-view`, `deck-view`, `mobile-deck-view`
- [Grid view](./grid-view.md)
- [Deck names, search and All files](./deck-names.md): `deck-list-trash`
- [Keep edits on the device and paint from it](./keep-typed-text.md): `tabs-offline`
- [Zoom and pan the slide](./navigate-zoom-pan.md)
- [Move and resize an element](./move-resize.md)
- [Select layers on a slide](./canvas-select.md)
- [Add a text layer and delete a layer](./element-edits.md)
- [Add a picture](./picture-add.md)
- [Insert a shape](./shape-insert.md)
- [Search actions, icons and logos](./actions-search.md)
- [Bring an element forward or send it backward](./element-order.md)
- [Group and ungroup elements](./group-elements.md)
- [Auto layout frames](./auto-layout-frame.md)
- [Connectors and diagrams](./connector-diagram.md)
- [Set an element's design from the Design panel](./design-panel.md)
- [Set a slide's background](./slide-background.md)
- [Slide commands and Present](./slide-commands.md): `present-cubes`, `present-guest`
- [Undo and redo the person's edits](./person-undo.md): `block-round-trip`, `calendar-undo`, `chart-by-hand`
- [Speaker notes](./speaker-notes.md)
- [Slide paint](./slide-paint.md): `path-paint`, `path-seams`
- [Slide size](./slide-size.md): `slide-size`
- [New page](./new-page.md): `new-page`
- [Export a PDF](./export-pdf.md)
- [Export a PowerPoint file](./export-pptx.md)
- [Export as PNG](./export-png.md)
- [Share a deck](./share-deck.md)
- [Community](./community.md)
- [Mask layers](./layer-masks.md)
- [Send feedback](./send-feedback.md): `send-feedback`
- [Delete account](./delete-account.md)
- [Ask Aira through the server](./aira-turn.md): `aira-panel`
- [Connected agents](./connected-agents.md): `connected-agents`, `consulting-mcp`, `execute-agent`, `hostile-content`
- [Ask Aira in the Agent panel](./aira-panel.md): `aira-attachments`, `aira-chat-context`, `aira-panel`, `aira-repair-check`, `aira-resume`, `aira-run-views`, `aira-unplanned-check`
- [Agent recipes and kit pieces](./agent-recipes.md)
- [Usage page](./usage-page.md): `usage-page`
- [Sign in](./sign-in.md): `account-name`, `sign-in-mail`, `sign-in-pages`
- [Get a first file from the show](./first-show.md): `first-show`
- [Landing page on a phone](./landing-page.md): `landing-pages`
- [Join the Pro waitlist](./waitlist.md)
- [Run it yourself with no outside service](./self-host.md): `outside-hosts`
