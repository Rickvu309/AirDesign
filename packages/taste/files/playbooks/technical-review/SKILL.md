---
name: technical-review
description: "Read when the deck explains a system, an architecture, a design choice or an engineering plan to engineers, even one that asks for a go or no-go."
---

# Technical review

The readers build things. They want the mechanism, the trade-off chosen and the evidence behind it, stated precisely, because a misread here costs weeks.

Work freely. At each pause point, stop and confirm every item. Fix what fails before you go on.

## Pieces that fit this job

Options, chosen by what the slide must explain. Read a block's guide with `kit/<block>` and place it with `insert({ kind: "block", ... })`; copy a `kit/<piece>` with `copy`. `kit/jobs/<job>` lists every other block for a job.

- The system at its boundary, its users and the outside systems it talks to: `system-context`.
- A system's running parts and the calls between them: `architecture`, one link per caller and receiver, each part with its service's own `icon` from `icons({ query, pack })` (AWS, GCP, Azure, Kubernetes, tech), and `zones` for a cloud, VPC, subnet or cluster. For a drawing the block cannot hold, copy `kit/cloud-zone` and `kit/service-card`.
- Messages and replies in one scenario, in time order: `sequence-diagram`. Records and how they relate: `entity-relationship`.
- Steps in order: `process-flow`, `flowchart` when steps branch on decisions, `pipeline` for data through each handoff, `swimlane-flow` for who does each step, `how-it-works` when numbered steps tie a diagram to its explanation.
- Options against criteria: `options-table`, the chosen option named, `comparison` for two or three in words, `weighted-scoring` when the weights are agreed, `table` for exact values.
- A canary, rollout or experiment: `line`, the changed group in the accent against the unchanged baseline in gray, the change marked, or `test-result` for two arms with the effect and its interval.
- A measurement over versions or time: `line` or `column`. Ranked costs or latencies: `bar`. The spread of latencies: `box-plot`.
- The interface itself: `api-example` for a request and its response, `code-block` for an excerpt that shows the mechanism, `terminal-output` for a command and what to check.
- The plan: `milestones` for key dates on one track, `roadmap` for deliveries by period, `critical-path` when tasks wait on each other. Set the exhibit's `source` to the dataset or benchmark report when the block accepts it.

## Pause 1: Setup

- [ ] The session type is stated: inform, decide, or solve a problem together.
- [ ] Jargon stays only where every reader shares it; any other term is defined once where it first appears.
- [ ] An unfamiliar system is shown as its parts before any conclusion about it.
- [ ] The plan is 5 to 8 slides with the cover, with no appendix, divider or recap slide unless the person asked. Each ask or finding keeps the slide with its evidence.

## Pause 2: Content

- [ ] Each component says what it does, how, and why it exists.
- [ ] Principles and trade-offs come before tactical detail; detail goes in a table on the slide that needs it, or is left out.
- [ ] Judgment calls, assumptions, dependencies and risks each have a slide or a row.
- [ ] A comparison of three or more options on three or more criteria is a table.
- [ ] No sentence runs past two clauses; nuance goes into points or table rows.
- [ ] Every total is re-added from its parts, and every percentage and difference recomputed, before it goes on a slide. Where the material's own figure disagrees, the slide shows the recomputed one, and the gap, both figures named, sits under the exhibit it changes.

## Pause 3: Headlines

- [ ] Each title is one sentence of 12 words or fewer, two lines at most.
- [ ] Each title asserts the choice made or the finding: "A queue between ingest and render keeps p99 under 200 ms".
- [ ] Precision wins over punch: units, versions and conditions are named.
- [ ] Read alone, the titles go: problem, constraints, design, evidence, plan.
- [ ] Every number, date and name in a title matches the material exactly (4.8 ms stays 4.8 ms) or, for a total you re-added, your figure with the material's named on the slide, and a date or deadline appears only when the material gives it or one step of arithmetic on it does.
- [ ] The last slide is the decision asked for or the plan, with owners and dates.

## Pause 4: Visuals

- [ ] Diagrams run left to right or top to bottom, the path under discussion in the accent and the rest in neutral.
- [ ] Every arrow is attached to its boxes, and every box name matches the words in the body.
- [ ] A canary or experiment result is a `line` block with the change marked, or `test-result` for two arms with the effect and its interval, never a table of the same numbers.
- [ ] Tables carry horizontal rules only, numbers right-aligned.
- [ ] Every measurement names its setup and its source.
