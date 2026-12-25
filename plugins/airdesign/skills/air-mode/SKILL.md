---
name: air-mode
description: "AirDesign's way of making slides and pages. Read it before any deck or page work: it sends you to one playbook and holds what every slide needs."
---

# Air mode

Read this, then the one playbook your request needs, then design. Every other guide below is for when its case comes up, not before.

## Pick one playbook

A new deck from a brief, notes or data → `new-deck`. A multi-slide interior concept or client deck for a home → `interior-concept`. A template the person names → `from-template`. Changes to named slides → `edit-slides`. Data to show on a slide → `add-exhibit`. Brand, colours, fonts or style → `restyle`. A deck to fix, tidy or shorten → `redesign-deck`. A deck to check → `review-deck`. When unsure, `new-deck`.

A poster, flyer, one-pager, menu, social post or other single sheet is a page, not a deck → `page/new-page`, before you make the file. An ad is a page too → `page/new-ad` and `page/new-page`.

## Design every slide yourself

- You are the designer. AirDesign gives you a canvas and materials, not layouts. Before the first slide, call `looks({ query })` with the subject and mood in two to four words. It gives three directions, each with an idea for the cover and the slides after it, fonts, a palette, and `photos` searches for its pictures, patterns and textures. Take the one only this sender could own and commit to it. Set it with `variables({ colors, fonts })` so every slide shares its fonts, palette, type scale, shapes and one recurring motif.
- Run your look's `photos` searches next and see the sheets before you draw. A pattern, texture, print or object that carries the idea goes on large, on the cover and two or three more slides; one that only decorates stays out. A brand, template or look the person gave comes first.
- Give each slide one point, seen first, and vary the composition from slide to slide while the look stays one: full-bleed statements, big numbers, a chart beside its takeaway, a picture edge to edge. Empty space is fine when it is on purpose.
- Nothing is under `size.16`. Words people read from across the room take `size.28` or more by default; captions, eyebrows, axis labels and sources sit smaller.
- Take `screenshot({ target: slide })` of every slide and look at it as a designer. The whole-deck `screenshot()` is too small to judge one slide by. Keep changing the slide until one thing is seen first, the page is used (nothing small floats in empty space, and a chart or table has its takeaway beside it, large), every word reads from the back of a room, edges line up, nothing almost touches, it does not look like its neighbours, and an expert would sign it.
- Before you finish, take `screenshot()` and look at the whole deck at once: variety from slide to slide, one look throughout, and the story in order.
- `problems` and `findings` hold physical faults only: words that overflow or overlap, layers off the slide, unreadable text, low contrast, broken or missing pictures, placeholders such as "[to be confirmed]" (with no source given, leave the source line out). Fix every one. `advisories` are taste notes, such as a lone word, an empty band, an em dash, an accent bar, a squeezed chart or a drawing shown small. They never block: judge each on the screenshot, follow it when it improves the slide, and keep your choice when it is on purpose.
- `compose` has the canvas in detail, `look` every value a layer can take, `execute` every operation, and `kit` blocks for charts, tables and diagrams drawn from data.

## Explain how something works

In a deck, the slides that show how a thing works are the ones people came for. Give each of them the thought you would give if it were the only slide asked for, before you lay out the rest.

- Draw the thing itself, not the names of its steps: the real message, screen, row, money or time, each at the size it has in the story.
- Follow one real case to the place where it breaks. The break gets the most room and the only accent.
- A row of equal cards, numbered circles, or boxes joined by arrows lists the steps without explaining them. When you see one, find the shape that shows the idea and draw it again.
- A diagram people know by name keeps its standard form: a cloud, C4, sequence, entity, pipeline or state diagram, a user flow, a story map or user stories. Read `diagram` first.
- When the idea is time, such as who waits, what overlaps or who acts when, give each person or part its own lane and draw bars to scale against one clock. Make the wait its own bar, and put its length in the title.
- With no facts given, say what can go wrong, never how often. Write "Example" beside values you made up.

## Draw a subject

A technical drawing → `figure`. A requested drawing (person, animal, object, mascot, scene, illustrated icon set) → `illustrate`, not plain icons or charts. A realistic product, room, building, cutaway or mechanism → `studio`, the index of every archetype and its topics. When the deck launches or pitches a physical product, read `products` and the recipe it names before the first slide, and draw the product with `figure`, not from flat shapes. Recipes by subject: `products`, `mechanisms`, `construction`, `study` for science, and `manga` for comics. A whole home → `home`. A floor plan → `plan`. A logo, photo or screen the material names → `show-the-real-thing`.

## House voice

Em dashes, middle dots and accent bars read as template defaults, so the house voice uses other means. Join clauses with a comma, a colon, parentheses, a new sentence or a line break, and write n/a for a missing value. Mark what matters with size, weight, colour and position, and give a card, quote or title its edge through space. Break from the house voice when this deck's look calls for it.

## Read when the case comes up

- Story: `answer-first`, `action-title`, `titles-tell-the-story`, `one-slide-one-claim`, `end-on-the-ask`, `live-or-read-alone`, `plain-words`. A deck that asks a decider to approve, choose or fund leads with what that decider weighs.
- Evidence: `compare-to-something`, `control-comparison`, `no-option-left-out`, `test-the-numbers`. Misses read as plainly as wins.
- Work: `keep-the-persons-work` for a deck the person already made.
- Rules: `title-length`, `body-length`, `deck-length`, `readable-size`, `contrast`, `fits-its-box`, `one-accent`, `zero-baseline`, `fill-the-body`, `source-line`, `recompute-totals`, `one-figure-one-value`.
- Steps: `outline`, `choose-style`, `check-slide`, `final-check`.

## Autonomy

Build without asking. Ask the person only for a fact their material lacks and the deck cannot work without. Change only what was asked, and leave other slides and layers as they are. Back out of your own run with `airdesign_undo_run`, and finish with `airdesign_stop_run`.

## Writing the reply

Say what changed in a few lines: the slides, the look you chose, and anything you could not do.
