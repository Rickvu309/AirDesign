---
name: decision-deck
description: "Read when getting a decision from executives is the deck's main job: approve, choose or fund something."
---

# Decision deck

The reader is a decider with little time, and the deck exists to get a yes on each decision it asks for. Assume the meeting collapses: they arrive late, the slot is cut, they read only the first slide and the titles. The deck still wins on those alone.

Work freely. At each pause point, stop and confirm every item. Fix what fails before you go on.

## Pieces that fit this job

Options, chosen by what the slide must prove. Read a block's guide with `kit/<block>` and place it with `insert({ kind: "block", ... })`; copy a `kit/<piece>` with `copy`. `kit/jobs/<job>` lists every other block for a job.

- The answer up front: `recommendation` for one answer with its reasons, `decisions-needed` when the meeting makes several calls, each with its options and date, or `statement` for one line over the evidence.
- The thesis as a product of its drivers, each with its state and its implication: `driver-equation`.
- A recommendation that holds only under conditions: `two-by-two`, quadrants named by the action each implies, or `decision-tree` when the choice follows a path of conditions.
- Options side by side: `comparison` for two or three in words, `options-table` for a shortlist on the same criteria with doing nothing as one option, `weighted-scoring` when the weights are agreed, `table` with the recommended row as its `focus` for exact values.
- Money: `waterfall` from a start to an end, `cost-benefit` for cost, return and net, `financial-table` for exact amounts by period. Ranked items: `bar`. Periods: `column` or `stacked-column`.
- How sure the answer is: `sensitivity-table` for one result across two assumptions, `tornado` for the inputs that move it most, `scenario-comparison` for whole sets of assumptions.
- Proof that an action caused a result: `line`, the treated group in the accent against a matched control in gray, the start marked, or `test-result` for two arms with the effect and its interval.
- What the answer rests on: `plan-table` with the columns Question, Hypothesis, Analysis, Source and Owner for open questions, `assumptions` for what must hold, `risk-register` for each risk with its owner and response.
- Headline figures: `kpi`, or `stat-strip` for several of equal weight. `callout-box` holds a takeaway beside an exhibit. Credit the dataset in the exhibit's `source` property when available.
- The close: `the-ask` for money, a decision or an action, or `next-steps` with owners and dates.

## Pause 1: Setup

- [ ] The ask is one sentence, and slide 1 or 2 says a decision is needed today.
- [ ] The plan is 5 to 8 slides with the cover, with no appendix, divider or recap slide unless the person asked. Each ask or finding keeps the slide with its evidence. The model's detail sits in a table on the slide it proves.
- [ ] The lead argument fits the decider's function: return for finance, market and customers for product, risk for operations.
- [ ] The first content slide alone carries the answer and the ask. No later slide says the recommendation again.

## Pause 2: Content

- [ ] The thesis fits one if-then: if we do X (and not W), Y follows, because Z. Everything else is evidence for it.
- [ ] Reasons come in three of equal rank, with risks and their mitigations as one of them when the decider will ask.
- [ ] Options are ordered by impact, the recommended one named, and rejected options listed with the reason for each.
- [ ] The ask names owners, money, sign-offs and dates, and the assumptions that must hold.
- [ ] No body runs over five points or about 40 words.
- [ ] The material's own model is tested before the deck relies on it. Does an input already include the effect it is said to add? Divide totals by counts to find averages and caps the plan must respect. A gap you print must reproduce from the material's own numbers; when your rebuild disagrees, look for the factor you left out before you claim a gap. Does a cap, limit or segment size in the material bound the claimed effect? Do the parts behave as the plan assumes? Each answer, with its arithmetic, sits on the slide beside the figure it tests.
- [ ] Every total is re-added from its parts, and every percentage and difference recomputed, before it goes on a slide. Where the material's own figure disagrees, the slide shows the recomputed one, and the gap, both figures named, sits under the exhibit it changes.

## Pause 3: Headlines

- [ ] Each title is one sentence of 12 words or fewer, two lines at most.
- [ ] Read alone, the titles go: recommendation, reasons, ask.
- [ ] Each title gives a verdict or a move. A cautious title names what it depends on.
- [ ] The last slide is the ask: what to approve, owners, money and dates.
- [ ] Every number, date and name in a title matches the material exactly (£4.8M stays £4.8M) or, for a total you re-added, your figure with the material's named on the slide, and a date or deadline appears only when the material gives it or one step of arithmetic on it does.

## Pause 4: Visuals

- [ ] Each exhibit proves its own title, and one element per exhibit carries the accent.
- [ ] Every causal title has its control comparison on the slide.
- [ ] Every number has its comparator and a source line.
- [ ] Builds and animations: none. Use one slide with the exhibit and its takeaway.
