---
name: diagnosis-review
description: "Read when the deck is a readout of what happened and why, even one that ends with an ask: a quarterly or board update, a survey, hiring status, operations metrics, a post-mortem."
---

# Diagnosis review

The reader wants an honest account: what moved, why it moved, and what happens next. Reviews travel, so the deck makes its case read alone, from the titles and the first slide.

Work freely. At each pause point, stop and confirm every item. Fix what fails before you go on.

## Pieces that fit this job

Options, chosen by what the slide must prove. Read a block's guide with `kit/<block>` and place it with `insert({ kind: "block", ... })`; copy a `kit/<piece>` with `copy`. `kit/jobs/<job>` lists every other block for a job.

- Results against target: `kpi`, the target beside each actual, `target-against-actual` item by item against plan, `kpi-dashboard` for one area's status at a glance, `kpi-with-trend` for a level with its history.
- A result over periods: `column`. Many measures, each with its trend: `sparkline-table`. A change in mix under a flat total: `stacked-column` with the part that moved as its `focus` and the breaking period named in the title.
- Beats and misses against plan, budget or last period: `variance-chart`. Signal against routine noise: `control-chart`, the points outside its limits named.
- What moved a number from one period to the next: `waterfall`.
- Cause and effect: `line`, the treated group in the accent against a matched control in gray, the intervention marked, or `test-result` for two arms with the effect and its interval.
- Causes laid out: `issue-tree` for competing hypotheses, each leaf marked proven, disproven or open with its evidence in the leaf; `fishbone` to sort possible causes; `pareto` for how much of the total the leading causes explain. Causes still open, with the analysis that will test each and its owner: `plan-table` with the columns Question, Hypothesis, Analysis, Source and Owner.
- Segments ranked: `bar`. Entities with their metrics: `table`, grouped by segment, the row the title names as its `focus`. Retention by starting cohort: `cohort-table`. Survey answers from disagree to agree: `diverging-bar`. A rate that varies by region: `value-map`.
- Takeaways: `callout-box` beside an exhibit, `findings-and-implications` to turn several findings into what each means. Credit the dataset in the exhibit's `source` property when available.

## Pause 1: Setup

- [ ] Slide 1 or 2 says what kind of session this is (inform, or solve a problem) and what the reader must do, if anything.
- [ ] The plan is 5 to 8 slides with the cover, with no appendix, divider or recap slide unless the person asked. Detail sits in a table on the slide that needs it. Each ask or finding keeps the slide with its evidence.
- [ ] A reader new to the topic gets one context slide, and every acronym is spelled out once.
- [ ] Every point reads alone: a subject and a claim, never a teaser.

## Pause 2: Content

- [ ] The break in the pattern has a title: the dip after steady growth, the lagging segment, the mix shift under a flat total.
- [ ] Segments go down to the break and stop before samples too small to act on; each cut shows its sample size.
- [ ] Causes come from a tree whose first split leaves no third option, and no cause sits in two branches. Each cause is marked proven, disproven or open, with its evidence.
- [ ] A causal claim has a matched group that held flat, and a lift bigger than the metric's normal swing (1 to 1.5 standard deviations). Otherwise it reads as directional.
- [ ] Each result sits beside a like-for-like benchmark, the market's rate or its own history.
- [ ] Credit for a lagging metric goes to the work that drove it, not to a new initiative.
- [ ] The material's own model is tested before the deck relies on it. Does an input already include the effect it is said to add? Divide totals by counts to find averages and caps the plan must respect. A gap you print must reproduce from the material's own numbers; when your rebuild disagrees, look for the factor you left out before you claim a gap. Does a cap, limit or segment size in the material bound the claimed effect? Do the parts behave as the plan assumes? Each answer, with its arithmetic, sits on the slide beside the figure it tests.
- [ ] Every total is re-added from its parts, and every percentage and difference recomputed, before it goes on a slide. Where the material's own figure disagrees, the slide shows the recomputed one, and the gap, both figures named, sits under the exhibit it changes.

## Pause 3: Headlines

- [ ] Each title is one sentence of 12 words or fewer, two lines at most.
- [ ] Read alone, the titles tell the story: result, break, cause, next step.
- [ ] Misses appear in titles as plainly as wins, in one tone across the deck.
- [ ] Each title passes the obviousness test: a reader could disagree with it.
- [ ] Every number, date and name in a title matches the material exactly (£4.8M stays £4.8M) or, for a total you re-added, your figure with the material's named on the slide, and a date or deadline appears only when the material gives it or one step of arithmetic on it does.
- [ ] The last slide is the next steps, with owners and dates.

## Pause 4: Visuals

- [ ] A test-versus-control result is a `line` block with the intervention marked, or `test-result` for two arms with the effect and its interval. It replaces a table of the same numbers.
- [ ] Every colored hit or miss shows its target beside it. Green means progress, amber short of goal, red risk.
- [ ] One element per exhibit carries the accent, and it is the one the title names.
- [ ] Each exhibit proves its own title, and each slide with outside or derived numbers has a source line.
