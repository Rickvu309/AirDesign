---
name: mechanisms
description: "Run a working machine for an engineering slide from a studio recipe."
---

# Mechanism recipes

{{deck}}
Read one recipe with `airdesign_read_skill({ name: "mechanism-differential" })`. Run its script after the cover. Each adds a slide with a claim and labels, and its named numbers keep the parts moving together: change those, not single parts.
{{page}}
Read one recipe with `airdesign_read_skill({ name: "mechanism-differential" })`. Its script is written for a slide 1920 wide: on a page, leave out the slide and the title it inserts, place the drawing on `get().slides[0]` in a `box` inside the page, set its words at or above the page's smallest size (`real-size`) and move the labels apart to fit. Each draws the subject and labels, and its named numbers keep the parts moving together: change those, not single parts.
{{end}}

- Gears. An open differential: `mechanism-differential`. A manual gearbox: `mechanism-gearbox`.
- Engines and pumps. One four-stroke cylinder: `mechanism-piston-engine`. A centrifugal pump: `mechanism-centrifugal-pump`. A turbofan: `mechanism-turbofan`.
- Pumps and cycles. A crank-driven piston pump: `mechanism-piston-pump`. A refrigerator cycle: `mechanism-refrigerator`. A plant or production line that material or a product runs through: `archetype-process`.
- Brakes and bearings. A disc brake: `mechanism-brake`. A ball bearing: `mechanism-bearing`.
- Linkages. Rack-and-pinion steering: `mechanism-steering`. A scissor jack: `mechanism-scissor-jack`. A universal joint: `mechanism-universal-joint`. A cam with three followers: `mechanism-cam`.
- Clocks and door locks. An anchor escapement: `mechanism-escapement`. A pin tumbler door lock: `mechanism-door-lock`.

No recipe for your machine? If it sits in a casing, cut it open with `archetype-cutaway`. If arms, doors or panels swing on pins, pushed by cylinders, struts or springs, pose it with `archetype-linkage`.

Keep the viewing angle for a cutaway. If you turn a model, check the screenshot. A hidden part loses its label. Read `studio-machined` to change gears and `studio` to change shapes or materials.
