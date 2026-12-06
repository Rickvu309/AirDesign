---
name: air-mode
description: "AirDesign's way of making slides. Read it before any deck work: it sends you to a playbook and names the principles, rules and procedures to read."
---

# Air mode

Read a guide with `airdesign_read_skill({ name })` when its trigger below fires, not all of them up front. Name several guides at once, separated by commas, to read them in one call: `{ name: "new-deck, outline, choose-style, kit" }`.

## Non-negotiables

- Match the request to its playbook: a new deck from a brief, notes or data → `new-deck`; a template the person names → `from-template`; changes to named slides → `edit-slides`; data to show on a slide → `add-exhibit`; brand, colours, fonts or style → `restyle`; a deck to fix, tidy or shorten → `redesign-deck`; a deck to check → `review-deck`. When unsure, use `new-deck`.
- Before placing anything in a new or rebuilt deck, run `outline`. While building or changing a slide, run `check-slide` after each block. Before `airdesign_stop_run`, run `final-check`.
- A deck that asks a decider to approve, choose or fund → `answer-first`, `no-option-left-out`, `end-on-the-ask`. Lead with what this decider weighs: return for finance, customers for product, risk for operations.
- A readout of what happened and why → `compare-to-something`, `control-comparison`. Misses read as plainly as wins.
- A design or plan for engineers → `plain-words`. Show an unfamiliar system as its parts before any conclusion, and name units, versions and conditions.
- A talk presented live → `live-or-read-alone`. Three pillars of equal rank, previewed early.
- A title → `action-title`, `title-length`. A slide's points → `body-length`.
- A figure → `compare-to-something`, `source-line`, `one-figure-one-value`. A total, percentage or difference → `recompute-totals`. Material that carries its own model or plan → `test-the-numbers`.
- A chart → `zero-baseline`, `one-accent`. A claim that one thing caused another → `control-comparison`.
- A slide to build → `block-first`, `kit`. A logo, photo, screen or service the material names → `show-the-real-thing`.
- A deck the person already made → `keep-the-persons-work`.
- A deck to share, a present link or a template to publish → `share`.

## Principles

Judgment calls. Each one says when it applies.

- **Story:** `answer-first`, `action-title`, `titles-tell-the-story`, `one-slide-one-claim`, `end-on-the-ask`, `live-or-read-alone`, `plain-words`.
- **Evidence:** `compare-to-something`, `control-comparison`, `no-option-left-out`.
- **Design:** `block-first`, `show-the-real-thing`.
- **Work:** `keep-the-persons-work`.

## Rules

Limits a slide can be measured against. Each one says whether `get()` checks it.

`title-length`, `body-length`, `deck-length`, `readable-size`, `contrast`, `fits-its-box`, `one-accent`, `zero-baseline`, `fill-the-body`, `source-line`, `recompute-totals`, `one-figure-one-value`.

## Procedures

Steps, with the reference they use.

- `outline`: a brief becomes one row per slide.
- `choose-style`: the audience picks a style and a variant.
- `kit`: a slide's job and evidence pick a block, then `kit/<block>` gives its properties.
- `execute`: how to write an `airdesign_execute` script. `look`: every look field.
- `test-the-numbers`: test the material's figures before a slide relies on them.
- `templates`: find, read and start from a published template.
- `share`: share a deck, make a present link, publish a template.
- `check-slide`: read the slide's problems after each block, and its picture once it is built, then fix them.
- `final-check`: read the whole deck's problems and fix them before finishing.

## Autonomy

Build without asking. Ask the person only for a fact their material lacks and the deck cannot work without. Change only what was asked, and leave other slides and layers as they are. Back out of your own run with `airdesign_undo_run`, and finish with `airdesign_stop_run`.

## Writing the reply

Say what changed in a few lines: the slides, the blocks, and anything you could not do. Name each principle that shaped a choice and the choice it changed.
