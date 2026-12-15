# Look

`look`, `compare`, `sheet` and `states` are commands of `../bin/verify-airdesign.mjs`. Each prints one JSON line: `states` lists the named states, and the others give counts and paths.

## look

`look` ranks each finding. Rank 1: a person loses content or a control. Rank 2: readability or layout. Rank 3: a hint.

## compare

`compare` puts the design screen beside the real page, region by region. Regions are the `data-*` handles both sides share, listed in `compare.mjs`. A region that holds content, such as a slide, compares only its frame, so `compare` never judges slide content, words, counts or pixels. A region with no handle cannot be compared: add the same `data-` attribute to the design screen and the real component.

## states and sheet

To add a state, add `states/<name>.mjs` that default-exports the state, named after its file. Reuse a journey's capture when one shows the state. A driver that two states share goes in its own module beside `states.mjs`, never in `states/`.

## The Design panel beside Figma

`panel-kinds.mjs` reaches the Design panel of each kind on a Doom deck; the states `panel-<kind>` use it. `panel-shots.mjs` puts each panel beside Figma's screenshot of the same kind:

```sh
PANEL_OUT=<folder> PANEL_FIGMA=<folder with text.png, shape.png, picture.png, connector.png, pair.png, slide.png> \
  $V journey <run> .agents/skills/verify-airdesign/look/panel-shots.mjs
```

`PANEL_KINDS` narrows the set. Figma's screenshots stay out of the repository. Open every `beside-*.png` and name each difference you see.

For reference-led changes and feedback about proportions, alignment, names, or button borders, follow [the design review](design-review.md).

## Detectors

`detectors.mjs` is the table; fixtures are in `tests/browser/design-detectors.spec.ts`. What each cannot judge is yours to check:

| Detector            | Cannot judge                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| overflowing-text    | text in a canvas or image; covers that ignore the pointer; text past a slide's own edge, which is off the slide as in PowerPoint |
| invisible-control   | whether a painted control is understandable                                                                                      |
| internal-identifier | an internal word that reads as English, such as a one-word refusal code                                                          |
| empty-region        | a peek under 12% of the screen; whether blank space serves the design; slides, the canvas and filmstrip are meant to leave room  |
| stray-focus-edge    | focus that was elsewhere during the scan, or a ring drawn with a border or shadow                                                |
| truncated-text      | whether the cut was meant                                                                                                        |
| stacked-frames      | whether two frames were meant                                                                                                    |
| text-contrast       | text over an image, gradient, canvas, filter or translucent layer; text on slides                                                |
| focus-visible       | focus states the page was not put in                                                                                             |
| dead-control        | listeners added with `addEventListener`; a finding is a candidate to click                                                       |
| off-token           | whether the exception was meant; only with `--off-token`                                                                         |

Nothing here judges taste, hierarchy, whether words are true for their situation, or whether a flow makes sense. A failed deck list that says "Unable to finish this run" passes every detector.
