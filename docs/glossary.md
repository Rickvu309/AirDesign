# Glossary

Shared vocabulary across AirDesign. Where Figma Slides has a word, it is ours.

## Products and files

| Term        | Meaning                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------ |
| Platform    | AirDesign itself: one studio with one Home, one editor and one agent, where every product lives.                   |
| Product     | What a file is made with: Air Deck or Air Page.                                                                    |
| Air Deck    | The product that makes decks. Tell a story across slides.                                                          |
| Air Page    | The product that makes pages. Show one message on one page, to post or print.                                      |
| File        | One thing a person makes and opens from Home: a deck or a page. The word for either, or for both together.         |
| Deck        | What a person makes with Air Deck: slides, with the variables and style they share.                                |
| Page        | What a person makes with Air Page, in one size, such as A4 or Portrait. One file may hold several pages.           |
| Slide group | Figma's row of slides. Grid view shows each one as a row.                                                          |
| Variable    | A named value, such as a colour, a text style or a gap, that layers bind to by name.                               |
| Layer       | One element on a slide or a page: a frame, text, a shape or a picture. A frame holds other layers.                 |
| Part        | A small drawn piece blocks are built from, such as an axis, a header or an avatar.                                 |
| Block       | A linked design placed whole, such as a chart, a table or a diagram, made of ordinary layers.                      |
| Template    | A deck or page design made for reuse, drafted privately and used once published. It brings its own style and size. |
| Style       | A preset of variable values, such as `house`. Changing it restyles every bound layer.                              |
| Kit piece   | A design an agent copies in as plain layers it owns, unlike a linked block.                                        |

## Editing

| Term  | Meaning                                                                                    |
| ----- | ------------------------------------------------------------------------------------------ |
| Doom  | The core in `packages/doom`: layers, edits, undo and their guards.                         |
| Edit  | One change to a file in Doom's format. A person and an agent make the same edits.          |
| Run   | One agent request's edits, undone together.                                                |
| Taste | The parts, blocks, styles and guides agents design with, kept as data in `packages/taste`. |
| Guide | Text an agent reads before it designs, such as the `air-mode` guide.                       |

## Agents and views

| Term           | Meaning                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------- |
| Aira           | The agent inside the app, on the Claude SDK.                                                        |
| MCP            | How a person's own agent, such as Claude Code or ChatGPT, makes and edits their decks and pages.    |
| Grid view      | Every slide or page of a file at once, in rows.                                                     |
| Present mode   | A deck shown slide by slide. Its link also opens for someone who is not signed in. A page has none. |
| Chat deck view | The file card an agent's answer shows inside a chat, with a full-screen grid.                       |

## Workflow

| Term    | Meaning                                                                                                                 |
| ------- | ----------------------------------------------------------------------------------------------------------------------- |
| Pack    | A folder with a `pack.yml`. When it enforces privacy, another pack reaches it only through what that file makes public. |
| Gate    | `pnpm gate`, the local check that stamps a commit.                                                                      |
| The bar | The PR check that reads the title and body and flags a change that lowers the bar.                                      |
| Journey | A browser test that drives the real app.                                                                                |
| Race    | A test that fails under load and passes alone.                                                                          |
| `green` | The branch the production API deploys from. Web and site deploy from `main` after ci passes.                            |
