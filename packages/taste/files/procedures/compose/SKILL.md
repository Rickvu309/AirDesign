---
name: compose
description: "Run for a new deck from a brief, notes or data: the whole build in one script, every slide composed on the style's grid, with the principles and rules a new deck needs."
---

# Compose a new deck

With `exhibits`, this guide is enough to build a new deck: skip `execute` and every other guide. For any other job, read `air-mode`.

## Build a new deck in two scripts

1. Think first, in one pass, before writing any slide: who decides what, live or read alone, and one row per slide with its action title and its evidence. Test the material's numbers with the steps under Numbers, settle each figure once, the corrected one, and print that same value in every title, chart, table and note. Check every date against today's.
2. Create the deck: send the script `createDeck({ name, style })` with no `deck`. The answer gives `deck` and `slides`.
3. Send one script with that `deck` and no `runId`: one `compose` per slide, in order, then `stopRun()`. The first `compose` takes `slide: "<slides[0]>"`, so the cover replaces the empty first slide.
4. Read the answer. When `refused`, `sparse` and `problems` are all empty, the deck is done: reply. Otherwise send one more script with `deck` and no `runId` (the first run has stopped) that fixes them and ends with `stopRun()`: `refused` lists each refused slide with its note and the slide to put it `after`, so `compose({ after, ... })` adds it in place; `sparse` names slides that came out half empty and `problems` names what is off, so `compose({ slide, ... })` rebuilds a slide in place.

Take no screenshots and call no `get()` for a new deck: `compose` measures every word with the deck's fonts, fills the body and refuses what would not fit.

```js
compose({
  slide: "<slides[0]>",
  kicker: "Steering committee · 3 Dec",
  title: "Pocket: round-up savings, ready for April",
  text: "Fernway Bank · Product Marketing",
})
compose({
  kicker: "Decisions today",
  title: "Approve the £1.85M budget and open the beta to under-35s first",
  text: "Each decision unblocks the next gate.",
})
compose({
  title: "Paid social and out-of-home take 39% of a budget that adds to £1.90M",
  exhibit: {
    block: "bar",
    subtitle: "Budget by channel, £K",
    rows: [
      ["Paid social", 420],
      ["Out-of-home", 310],
      ["Other", 1170],
    ],
    focus: "Paid social",
  },
  text: "The lines add to **£1,900K**; the plan states £1,850K.",
  source: "Source: launch plan v0.7",
})
stopRun()
```

## compose({ ... })

Adds one slide, composed on the style's grid, and returns its id. Fields:

- `title` (required): the action title, one sentence that states the slide's claim.
- `kicker`: a short label above the title, such as "Why now" or "Finding 2".
- `text`: markdown. The dek under a statement, the notes beside an exhibit, the subtitle of a cover, the attribution of a quote.
- `exhibit`: `{ block, ...props }`, one block from `exhibits`. The slide owns the title and source; give the block's data, and `subtitle` for a chart's unit line.
- `figures`: 1 to 4 `{ value, label }`, the headline numbers. `points`: 2 to 4 `{ heading, text }`, parallel ideas.
- `source`: the source line, on every slide with outside or derived figures.
- `layout`: leave it out and the content picks it. `notes`: speaker notes. `slide`: rebuild that slide in place. `after`: a slide id to insert after.

Layouts, and what picks each:

| Layout      | Picked by                              | Use for                                                                                       |
| ----------- | -------------------------------------- | --------------------------------------------------------------------------------------------- |
| `cover`     | the first slide, title and text only   | the deck's opening                                                                            |
| `statement` | a later slide with title and text only | the answer, the ask, a turning point: one big sentence                                        |
| `figures`   | `figures`                              | one to four headline numbers, huge                                                            |
| `columns`   | `points`                               | two to four parallel ideas, options or phases, as numbered columns                            |
| `exhibit`   | `exhibit` alone                        | a chart, table or diagram across the full body                                                |
| `split`     | `exhibit` and `text`                   | an exhibit with the so-what beside it                                                         |
| `rail`      | asked, or a second exhibit in a row    | the title and notes in a left rail, the exhibit tall on the right; titles of 9 words or fewer |
| `quote`     | asked                                  | one sentence in someone's words; `text` names who said it                                     |
| `section`   | asked                                  | a divider, only in decks over 10 slides                                                       |

Two slides carry most of a deck's weight. Give the claim the decision rests on its own slide that checks it with the material's numbers, and say plainly when it does not hold. End on the ask with its options: `decisions-needed` or `options-table` as the exhibit and the recommendation in `text`, not a statement alone.

Give most exhibits a `text` with the so-what: an exhibit alone is right only when it fills the body, such as a chart; a short table or list alone leaves the slide half empty. A deck reads as designed when its layouts vary: open with `cover`, put the answer in a `statement` or `figures` slide, give each exhibit its own slide, and end on the ask. No two neighbouring slides share a layout unless the story needs the repeat.

## Story

{{guide:answer-first}}

{{guide:action-title}}

{{guide:titles-tell-the-story}}

{{guide:one-slide-one-claim}}

{{guide:compare-to-something}}

{{guide:no-option-left-out}}

{{guide:end-on-the-ask}}

{{guide:plain-words}}

{{guide:show-the-real-thing}}

## Numbers

{{guide:test-the-numbers}}

## Limits

{{guide:title-length}}

{{guide:body-length}}

{{guide:deck-length}}

{{guide:recompute-totals}}

{{guide:one-figure-one-value}}

{{guide:source-line}}

{{guide:zero-baseline}}

{{guide:one-accent}}

## Style

{{guide:choose-style}}

## Reply

Reply in two or three sentences: the deck's one point, and any gap in the material or figure you corrected. Every number on a slide comes from the material or from arithmetic you show on the slide, in `text` or `source`, such as "£115.2M = 180,000 pots × £640".
