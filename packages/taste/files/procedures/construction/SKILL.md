---
name: construction
description: "Run a labelled building construction detail from a studio recipe."
---

# Construction details

{{deck}}
Read one recipe with `airdesign_read_skill({ name: "construction-steel" })`. Run its script after the cover. Each adds a slide with a claim, numbered build-up steps and editable labels.
{{page}}
Read one recipe with `airdesign_read_skill({ name: "construction-steel" })`. Its script is written for a slide 1920 wide: on a page, leave out the slide and the title it inserts, place the drawing on `get().slides[0]` in a `box` inside the page, set its words at or above the page's smallest size (`real-size`) and move the labels apart to fit. Each draws the subject, numbered build-up steps and editable labels.
{{end}}

- Steel. A beam bolted to a column flange through an extended end plate in `construction-steel`.
- Timber. A timber frame wall built up layer by layer, from studs to cladding, in `construction-stud`.

Each recipe names its parameters at the top. Keep the viewing angle for the first render. A joint pulled apart with `apart` shows its holes, welds and bolts. Read `studio` to change a shape.
