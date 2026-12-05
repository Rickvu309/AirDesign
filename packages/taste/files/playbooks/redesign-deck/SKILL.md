---
name: redesign-deck
description: "Read when the person hands you an existing deck to fix, tidy, shorten or make look better."
---

# Redesign deck

The person's content is the material: their numbers, names and claims stay exactly as given. What changes is the order, the titles and the form. Read the whole deck before you touch a slide: return `get().slides` for the slide ids, then read each with `get({ target: slide })`, returning `nodes` in parts when an answer is cut.

Work freely. At each pause point, stop and confirm every item. Fix what fails before you go on.

## Pieces that fit this job

Options, chosen by the form each old slide should take. Read a block's guide with `kit/<block>` and place it with `insert({ kind: "block", ... })`; copy a `kit/<piece>` with `copy`. `kit/jobs/<job>` lists every other block for a job.

- Each title sits in the slide's title layer: edit that layer by its id, or insert text with `textStyle: "title"` when the slide has none.
- A block already on the deck keeps its link: change its data with `update({ target, props })` after reading `get({ target }).origin`.
- A pie, a donut or nested circles becomes sorted bars: `bar`, one share bar: `share-box`, or the parts of one total: `composition-bar`.
- A gridded or banded table becomes a minimal one: `table`, or `benchmark-table` when each measure has one standard, or `sparkline-table` when each measure has its history.
- Periods: `column` or `line`. Many trends at once: `small-multiples`.
- Use `callout-box` for one takeaway beside the exhibit.
- Boxes and arrows drawn by hand become `process-flow`, `flowchart` when they branch, `architecture` for running parts, or `sequence-diagram` for messages in time order. A picture with labels drawn over it becomes `annotated-picture`.
- Set an exhibit's `source` property when the block accepts it.

## Pause 1: Setup

- [ ] The ask and the mode are recovered from the old deck or the brief, and the ask is one sentence.
- [ ] The deck keeps its style unless that style is broken; a broken one is replaced by the style its job calls for.
- [ ] Every number in the old deck is listed, so none changes or goes missing by accident.
- [ ] The plan is 5 to 8 slides with the cover, with no appendix, divider or recap slide unless the person asked. Each ask or finding keeps the slide with its evidence.

## Pause 2: Content

- [ ] Each slide passes the remove test: without it, the story breaks. Slides that fail are merged or cut.
- [ ] Material that is merely interesting is cut.
- [ ] Lists are reordered so the most important item comes first.
- [ ] A data dump becomes groups with what to do about each.
- [ ] Every total is re-added from its parts, and every percentage and difference recomputed. Where the old deck's figure disagrees, the slide shows the recomputed one, and the gap, both figures named, sits under the exhibit it changes.

## Pause 3: Headlines

- [ ] Each title is one sentence of 12 words or fewer, two lines at most.
- [ ] Every label title is now a claim with a verb.
- [ ] The answer moved to the front; the titles alone tell the argument.
- [ ] Jargon titles are rewritten in plain words.
- [ ] Every number, date and name in a title matches the old deck exactly, and a date or deadline appears only when the old deck gives it or one step of arithmetic on it does.
- [ ] The last slide is the ask or the next steps, with the owners and dates the old deck gives.

## Pause 4: Visuals

- [ ] None of the old forms remain: pies, 3D, nested circles, gridded tables, animations, highlight sequences.
- [ ] Decorative icons, clip art and title underlines are gone.
- [ ] Green, amber and red match what each result means; one accent per slide.
- [ ] Every number matches the old deck, or the change is stated.
