---
name: from-template
description: "Read when the person names a template to build a deck from, by its name or its link."
---

# From a template

**You own the template's look.** Its theme, size and layouts stay. The person's material fills them.

1. Read `templates` for the operations. Find the template by the id in its `/t/<id>` link, or with `templates({ query })`, and read its outline with `template({ id })` in `execute`.
2. Run `outline` for the person's material, and match each row to a template slide by its job.
3. Start the deck with `createDeck({ template })`, then replace the sample words and figures slide by slide. Remove template slides the outline does not use.
4. Build a slide the template lacks from `kit` blocks, in the template's style.
5. Run `check-slide` on each slide as you build it.
6. Run `final-check`.

**Reply:** the template, one line per slide, and the template slides you removed.
