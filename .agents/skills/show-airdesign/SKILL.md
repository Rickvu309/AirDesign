---
name: show-airdesign
description: "Show a person what an agent will do, how part of AirDesign works, or what a change did, as one page: a decision, an issue tree beneath it, and the evidence under each branch. Use when the owner asks to see a plan, an option to choose, how something is organized, or the result and proof of finished work, in chat or in a PR, including the annotated before and after image a visible change needs."
disable-model-invocation: true
---

# Show AirDesign

Every Show output is one page: a decision at the top, an issue tree of two to four branches split on one axis, and the evidence under each branch. The picture is for skimming. The Markdown holds each claim's detail and evidence.

## Pick the job

| The person asks                     | Kind      | The first split                                                                  |
| ----------------------------------- | --------- | -------------------------------------------------------------------------------- |
| "What will you do?" "Which option?" | `decide`  | `options`; mark the one you pick `"chosen": true`                                |
| "How does this work?"               | `explain` | `steps` in time order (`"loop": true` when the last feeds the first), or `parts` |
| "Is it done and right?"             | `assure`  | `reasons`, each resting on Verify's evidence; a PR opens with this kind          |

Start from the question the owner asked, in their own words. "Should I add CI to Verify?" stays that question; never swap it for a title of what you built. The answer box replies to it directly.

## Write for the person reading it

The owner skims the picture and reads the Markdown, never the code. The claim is all the picture shows, so it must stand alone. Add a detail whenever the claim alone would make the owner ask "so what?" or "how?".

Write plainly, like one person talking to another. Name the thing before you explain it, give the mechanism instead of a label, keep one name per thing, and keep each sentence to one or two commas. If a box would make the owner ask "what does that mean?", rewrite it.

| Layer  | Instead of                                         | Write                                                          |
| ------ | -------------------------------------------------- | -------------------------------------------------------------- |
| Claim  | New only when main's state list lacks it           | New: main has never had this screen                            |
| Detail | Absent from the base registry, so the badge is set | Main's own list of screens leaves it out, so it really is new. |

## Write the tree

```json
{
  "kind": "assure",
  "question": "Can I trust what the before and after picture says about main?",
  "answer": {
    "claim": "The picture no longer calls a screen new when main simply failed to show it",
    "group": { "axis": "reasons", "covers": "what went wrong and the proof" },
    "children": [
      {
        "claim": "Before, any screen main failed to show was called new",
        "detail": "The tool saw any error on main and stamped that screen as new.",
        "evidence": [
          { "ref": ".agents/skills/verify-airdesign/look/fragment.mjs:24", "source": "Observed", "verdict": "passed" }
        ]
      },
      {
        "claim": "CI has not checked the change yet",
        "evidence": [
          { "ref": "https://github.com/Rickvu309/AirDesign/pull/<n>", "source": "Observed", "verdict": "open" }
        ]
      }
    ]
  }
}
```

```sh
node .agents/skills/show-airdesign/bin/logic.mjs tree.json [--out dir]
```

Evidence `source` is `Proposal` (an idea), `Prototype` (tried under a setup) or `Observed` (the real app, the code, a check). A box resting only on `Proposal` draws dashed: not built yet.

A PR lead looks like this:

```markdown
![<the answer>](<the published tree.png link>)

<details><summary>Detail</summary>

<tree.md>

</details>

**Risk:** <only for a one-way door or stored data>
```

The tool cannot see whether a split truly has no overlap, whether a claim is true, or whether a plain word is still jargon to the owner. That is your judgment: name the axis and what it covers honestly, and read every claim against its evidence before you show the page.

## When the evidence is a screen

A leaf about something a person sees rests on an image of it, made with [annotate.md](annotate.md). Crop it close to the part that matters, so the picture shows that spot and never a whole screen.

## Done when

The decision answers the person's question, the tool printed a verdict and no faults, and you read the PNG as a design.
