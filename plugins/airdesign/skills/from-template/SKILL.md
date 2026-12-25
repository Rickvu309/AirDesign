---
name: from-template
description: "Read when the person names a template to build a deck or a page from, by its name or its link."
---

# From a template

**You own the template's look.** Its theme, size and layouts stay. The person's material fills them.

1. Find the template by the id in its `/t/<id>` link, or with `templates({ query })`, and read its outline with `template({ id })` in `execute`.
2. Run `outline` for the person's material, and match each row to a template slide by its job.
3. Start the file with `createDeck({ template })`, then replace the sample words and figures slide by slide. Remove template slides the outline does not use.
4. Design a slide the template lacks with `compose`, from layers or `kit` blocks, in the template's style.
5. Run `check-slide` on each slide as you build it.
6. Run `final-check`.

**Reply:** the template, one line per slide, and the template slides you removed.
