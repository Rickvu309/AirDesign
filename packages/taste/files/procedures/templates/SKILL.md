---
name: templates
description: "Run when finding, reading or starting from a published template."
---

# Templates

A template is a deck someone published for reuse. These calls work with or without `deck`:

- `templates({ query?, scope?, limit? })` lists templates as `{ id, name, description, tags, author, visibility, slides, uses, mine, published }`. `scope` is `mine`, `shared` (invited by their owner), `community` or `all` (the default, all three). `query` finds words in the name, description or tags. `limit` is 1 to 20, 10 by default.
- `template({ id })` reads one, adding its slide titles as `outline` and its `fonts`, `colors` and `size`. A template shared with Everyone opens by the id in its `/t/<id>` link.
- `createDeck({ template, name? })` copies a template and its images into a new deck of your own. The template brings its own style and slide size, so `style` and `format` are refused beside it. A template you cannot open, one not yet published, or one whose images are missing is refused, and no deck is made.

One script can find and use a template: `const [found] = templates({ query: "pitch", scope: "community" }); createDeck({ template: found.id, name: "Acme seed pitch" })`. Then change the copy's words to the person's content.
