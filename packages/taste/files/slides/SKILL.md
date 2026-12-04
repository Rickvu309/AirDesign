---
name: slides
description: "Turn a brief into an outline of claims and evidence, then choose an editable block for each slide."
---

# Designing slides

## 1. Brief

Write down who will read the deck, what they should decide or understand, whether they'll read it alone or hear it presented, and what sources you have. Choose one playbook for that purpose.

- `playbooks/decision-deck` for an executive decision.
- `playbooks/diagnosis-review` for what happened and why.
- `playbooks/technical-review` for a design or plan engineers need to evaluate.
- `playbooks/pitch-keynote` for a pitch or talk presented live.
- `playbooks/redesign-deck` for an existing deck that needs work.

Choose the mode. A live deck has a speaker, so it gets short titles, few words and one thing to look at per slide. A read-alone deck is sent or read before the meeting, so its titles state full claims and its points stand without a speaker. When unsure, use read-alone.

Make 5 to 8 slides, the cover included, unless the person asks for more. Say the recommendation once, up front. The last slide is the ask or the next steps with owners and dates, never a recap.

When the person names a template or asks to reuse one, start from it with `createDeck({ template })` and keep its style; read the `execute` guide for `templates()` and `template()`. Otherwise choose a style for the audience. Use consulting for executive decisions and reviews, technical for engineering, neutral for team readouts, and midnight or editorial for a live pitch. Keep the existing style in a redesign when it fits. Read `airdesign_get_style {name: <style>}` for the style and its parameters.

## 2. Outline

Before placing anything, write one row per slide with its action title, evidence, and job from the `kit` index. Write each action title as one sentence of 12 words or fewer that states what the evidence shows. Name the source and the figure, comparison, quote or other evidence you will show.

| Action title                                | Evidence                                             | Slide job |
| ------------------------------------------- | ---------------------------------------------------- | --------- |
| Shared triage halved the median review time | Weekly queue export shows a drop from 38 to 19 hours | trend     |

Read the titles in order. The sequence should tell the deck's story on its own. Move the answer up, cut repeated claims and split a slide if a second claim needs its own evidence. Flag gaps in the source before you build.

## 3. Build

Apply the chosen style with `variables({ style, variant })` in `airdesign_execute`. For each slide, read `airdesign_read_skill({ name: "kit/jobs/<job>" })` and choose a block that fits the evidence and label lengths. Read the block's guide, then place it with the planned claim and evidence. Use the block's title field when it serves as the slide title. When the kit has no suitable block, build with editable layers.

After each slide, run `get({ target: slide })` and fix the reported problems. Review each slide with `screenshot({ target: slide })` when a painter is open. Check that the evidence earns the title, the main point draws the eye, and the slides read in sequence.

## Every slide

- Text takes its size from the theme's text styles, and nothing is under `size.24` on the 1920 by 1080 slide, chart labels and footnotes included. When content does not fit, split the slide or cut words.
- The main exhibit fills the body area, from `layout.region.body.y` for `layout.region.body.h`. An empty band over a quarter of the slide means the slide is unfinished.
- One accent per slide, on the thing the title names.
- One figure, one value: a number reads the same in the title, the chart and the table, with the same rounding.
- Bars and columns stand on a zero baseline unless a labelled axis break is the point.
