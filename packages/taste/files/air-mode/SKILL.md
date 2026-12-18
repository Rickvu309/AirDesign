---
name: air-mode
description: "AirDesign's way of making slides. Read it before any deck work: it sends you to a playbook and names the principles, rules and procedures to read."
---

# Air mode

Read a guide with `airdesign_read_skill({ name })` when its trigger below fires, not all of them up front.

## Non-negotiables

- Match the request to its playbook: a multi-slide interior concept deck or client presentation for a home → `interior-concept` first, then `home` for the plan, every room view and the full budget; a new deck from a brief, notes or data → `new-deck`; a template the person names → `from-template`; changes to named slides → `edit-slides`; data to show on a slide → `add-exhibit`; brand, colours, fonts or style → `restyle`; a deck to fix, tidy or shorten → `redesign-deck`; a deck to check → `review-deck`. When unsure, use `new-deck`.
- You are the designer, and every slide is yours to design from the layers up: read `compose` and `look`, which list everything you can use, before placing anything. Before placing anything in a new or rebuilt deck, run `outline`. While building or changing a slide, run `check-slide` after each block. Before `airdesign_stop_run`, run `final-check`.
- A deck that asks a decider to approve, choose or fund → `answer-first`, `no-option-left-out`, `end-on-the-ask`. Lead with what this decider weighs: return for finance, customers for product, risk for operations.
- A readout of what happened and why → `compare-to-something`, `control-comparison`. Misses read as plainly as wins.
- A design or plan for engineers → `plain-words`. Show an unfamiliar system as its parts before any conclusion, and name units, versions and conditions.
- A talk presented live → `live-or-read-alone`. Three pillars of equal rank, previewed early.
- A title → `action-title`, `title-length`. A slide's points → `body-length`.
- A figure → `compare-to-something`, `source-line`, `one-figure-one-value`. A total, percentage or difference → `recompute-totals`. Material that carries its own model or plan → `test-the-numbers`.
- Print only the sources and figures the material gives. With no source given, leave the source line out; never write a stand-in such as "[to be confirmed]".
- A chart → `zero-baseline`, `one-accent`. A claim that one thing caused another → `control-comparison`.
- Realistic 3D products, detailed components, cutaways and mechanisms → `figure` for technical drawings and `studio` for realistic ones, with its topics `studio-shapes`, `studio-forms`, `studio-furniture`, `studio-fixtures`, `studio-machined`, `studio-materials`, `studio-light` and `studio-explain`. An elevation, wall elevation, joinery or altar wall → `archetype-elevation` for a straight-on 2D drawing. A section, tube house (nhà ống), townhouse or its floors → `archetype-house`. A wet room or a room up to 10 m², including its finish board → `small-room`. A larger room or a cutaway → `archetype-room`. A concept deck, client presentation or several rooms of one home → `home`: plan, rooms and prices from one home. A loft, mezzanine, duplex or double-height room → `archetype-loft`. A room beside its plan or a before and after → `room-spreads`. A mood board → `mood-board`. A material or finish board, even beside an island → `finish-board`. An interior's products, prices or budget by room → `kit/product-list`. A floor plan, furnished plan or room layout → `plan`.
- A slide to build → `compose` and `look` for what you can use. A chart, table or diagram drawn from data → your own layers, or a block from `kit`. A logo, photo, screen or service the material names → `show-the-real-thing`.
- A deck the person already made → `keep-the-persons-work`.
- Words and marks on a slide → never an em dash or a middle dot (use a comma, a colon, parentheses, a new sentence or a line break, and n/a for a missing value); no coloured bar on the top or left edge of a card, callout, quote, title or slide, no rule down the left of a quote, no short rule above a title.

## Principles

Judgment calls. Each one says when it applies.

- **Story:** `answer-first`, `action-title`, `titles-tell-the-story`, `one-slide-one-claim`, `end-on-the-ask`, `live-or-read-alone`, `plain-words`.
- **Evidence:** `compare-to-something`, `control-comparison`, `no-option-left-out`.
- **Design:** `show-the-real-thing`.
- **Work:** `keep-the-persons-work`.

## Rules

Limits a slide can be measured against. Each one says whether `get()` checks it.

`title-length`, `body-length`, `deck-length`, `readable-size`, `contrast`, `fits-its-box`, `one-accent`, `zero-baseline`, `fill-the-body`, `source-line`, `recompute-totals`, `one-figure-one-value`.

## Procedures

Steps, with the reference they use. For science, `study` covers `study-heart`, `study-brain`, `study-eye`, `study-hip`, `study-animal-cell`, `study-flower`, `study-volcano`, `study-strata`, `study-motor`, `study-transformer`, `study-optics`, `study-leaf`, `study-plant-cell`, `study-neuron`, `study-dna`, `study-nephron`, `study-subduction`, `study-earth-layers`, `study-atom`, `study-lens`, `study-circuit`, `study-salt`, `study-sarcomere`, `study-chloroplast`, `study-water-cycle`, `study-meander`, `study-sound` and `study-digestion`. For a launch-deck product, `products` covers `product-camera`, `product-watch`, `product-phone`, `product-earbuds`, `product-sneaker`, `product-chair`, `product-espresso`, `product-lamp`, `product-kettle`, `product-headphones`, `product-speaker`, `product-game-controller`, `product-drone`, `product-smartwatch`, `product-toothbrush` and `product-computer-keyboard`. For a working machine, `mechanisms` covers `mechanism-differential`, `mechanism-gearbox`, `mechanism-piston-engine`, `mechanism-centrifugal-pump`, `mechanism-turbofan`, `mechanism-brake`, `mechanism-bearing`, `mechanism-piston-pump`, `mechanism-refrigerator`, `mechanism-steering`, `mechanism-scissor-jack`, `mechanism-universal-joint`, `mechanism-cam`, `mechanism-escapement` and `mechanism-door-lock`. For a building detail, `construction` covers `construction-steel` and `construction-stud`. A machine or product with no recipe starts from `archetype-cutaway`, `archetype-exploded` or `archetype-linkage`; `archetype-process` draws stations a flow or a product passes through, and `archetype-landform` a terrain block with rock beds. With no recipe, a living thing starts from `archetype-layers` or `archetype-branching`. A floor plan, a furnished plan or a room layout is `plan`.

- `outline`: a brief becomes one row per slide.
- `choose-style`: a deck starts in House, and its colours and fonts are yours to choose.
- `compose`: how to design a slide and judge it. `look`: everything a layer can take, with every value and limit. `kit`: blocks that draw a chart, table or diagram from data, then `kit/<block>` gives its properties.
- `execute`: how to write an `airdesign_execute` script. Read `manga` for comics and speech balloons, `manga-colour` for colour manhwa, `manga-ink` for tones, hatching and tracing. People on a slide or in a comic, hand-drawn and flat, are a peep (pose, face, hair, clothes). Manga stays the ink characters and the speech balloons.
- `test-the-numbers`: test the material's figures before a slide relies on them.
- `check-slide`: read the slide's problems after each block, and its picture once it is built, then fix them.
- `final-check`: read the whole deck's problems and fix them before finishing.

## Autonomy

Build without asking. Ask the person only for a fact their material lacks and the deck cannot work without. Change only what was asked, and leave other slides and layers as they are. Back out of your own run with `airdesign_undo_run`, and finish with `airdesign_stop_run`.

## Writing the reply

Say what changed in a few lines: the slides, the look you chose, and anything you could not do. Name each principle that shaped a choice and the choice it changed.
