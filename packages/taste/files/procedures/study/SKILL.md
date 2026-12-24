---
name: study
description: "Run a labelled 3D science lesson from a studio recipe."
---

# Study models

{{deck}}
Read one recipe with `airdesign_read_skill({ name: "study-heart" })`. Run its script after the cover. Each adds a slide with a claim and editable labels.
{{page}}
Read one recipe with `airdesign_read_skill({ name: "study-heart" })`. Its script is written for a slide 1920 wide: on a page, leave out the slide and the title it inserts, place the drawing on `get().slides[0]` in a `box` inside the page, set its words at or above the page's smallest size (`real-size`) and move the labels apart to fit. Each draws the subject and editable labels.
{{end}}

- Anatomy. Trace blood flow with `study-heart`, compare lobes with `study-brain`, follow light through `study-eye`, show a ball-and-socket joint with `study-hip`, follow an impulse to a synapse with `study-neuron`, trace filtrate through a kidney with `study-nephron`, follow food through `study-digestion` or slide the filaments of `study-sarcomere`.
- Biology. Locate organelles in `study-animal-cell`, set a plant cell apart with `study-plant-cell`, show how pollen moves in `study-flower`, cut through a leaf with `study-leaf`, find both stages of photosynthesis in `study-chloroplast` or pair the bases of `study-dna`.
- Earth science. Follow magma through `study-volcano`, find the gap in the rock record in `study-strata`, sink an ocean plate with `study-subduction`, cut into the planet with `study-earth-layers`, follow rain back to the sea in `study-water-cycle` or cut off an oxbow lake with `study-meander`. No recipe for your landform? Start from `archetype-landform`.
- Physics. Explain a split ring with `study-motor`, step down AC voltage with `study-transformer`, focus parallel rays with `study-optics`, form an inverted image with `study-lens`, follow current round `study-circuit` or send compressions through air with `study-sound`.
- Chemistry. Fill the electron shells of `study-atom` or stack the ions of `study-salt`.
- Processes. Material, energy or a product passing through stations, such as water treatment, a power station or a production line: `archetype-process`.

Keep the viewing angle for a cutaway. If you turn a model, check the screenshot. A hidden part loses its label. Read `studio` to change the shape, materials or camera.

No recipe for your subject? Concentric or stacked layers start from `archetype-layers`, and branching tapering tubes start from `archetype-branching`.
