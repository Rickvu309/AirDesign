import assert from "node:assert/strict"
import { markFaults, readsMarks } from "./banned-marks.mjs"

const em = "\u2014"
const dot = "\u00b7"
const en = "\u2013"

const planted = {
  "packages/taste/src/blocks/show/quote/block.ts": `caption: text("Northwind Retail ${dot} Board of directors"),\nline: "Margins held ${em} and grew",\nscope: "Q1 ${en} Q2",\nkey: "Open -- closed",\nunits: "kW\u2219h and N\u22c5m and a\u2027b",\nlist: "Cost \u2022 Speed",`,
  "packages/taste/files/variables/core.json": `{ "kicker": "Board ${dot} March", "aside": "fast ${em} cheap", "range": "4 ${en} 17 May", "note": "a -- b" }`,
  "packages/taste/files/air-mode/SKILL.md": `- Lead ${dot} Detail\n- Say it ${em} plainly\n- Weeks 2 ${en} 4\n- This -- that`,
}

const named = (faults) => faults.map((fault) => fault.split(": ")[1])

assert.deepEqual(
  named(
    markFaults(
      "packages/taste/src/blocks/show/quote/block.ts",
      planted["packages/taste/src/blocks/show/quote/block.ts"],
    ),
  ),
  [
    "middle dot (U+00B7)",
    "em dash (U+2014)",
    "spaced en dash (U+2013)",
    "spaced double hyphen",
    "hyphenation point (U+2027)",
    "bullet operator (U+2219)",
    "dot operator (U+22C5)",
    "bullet (U+2022) between two labels",
  ],
)
for (const file of ["packages/taste/files/variables/core.json", "packages/taste/files/air-mode/SKILL.md"]) {
  assert.deepEqual(named(markFaults(file, planted[file])).toSorted(), [
    "em dash (U+2014)",
    "middle dot (U+00B7)",
    "spaced double hyphen",
    "spaced en dash (U+2013)",
  ])
  assert.ok(readsMarks(file), file)
}
assert.match(markFaults("a.ts", `"a ${em} b"`)[0], /^a\.ts:1: em dash \(U\+2014\): write a comma, a colon/)
assert.match(markFaults("a.ts", `\n"a ${dot} b"`)[0], /^a\.ts:2: middle dot \(U\+00B7\): write a comma or a colon/)

assert.deepEqual(markFaults("a.ts", `"2016${en}2025", "Q1${en}Q2 2027", "4${en}17 May"`), [])
assert.deepEqual(markFaults("a.ts", String.raw`const blank = /^(?:[-\u2013\u2014]|n\/?a)?$/u`), [])
assert.deepEqual(markFaults("a.md", `\u2022 First point\n  \u2022 Second point\n"\u2022 In a string"`), [])
assert.deepEqual(markFaults("a.ts", "count--; x - y; pnpm test --run"), [])

assert.deepEqual(named(markFaults("a.ts", `"a \u2015 b", "a\u2e3ab", "a\u2e3bb", "a \ufe58 b", "a \u2012 b"`)), [
  "horizontal bar (U+2015)",
  "two-em dash (U+2E3A)",
  "three-em dash (U+2E3B)",
  "small em dash (U+FE58)",
  "spaced figure dash (U+2012)",
])
assert.deepEqual(
  named(
    markFaults("a.astro", `<p>a &mdash; b &${"#"}8212; c &${"#"}x2014; d &middot; e &${"#"}183; f &${"#"}xB7; g</p>`),
  ),
  [
    "em dash written as an HTML entity",
    "em dash written as an HTML entity",
    "em dash written as an HTML entity",
    "middle dot written as an HTML entity",
    "middle dot written as an HTML entity",
    "middle dot written as an HTML entity",
  ],
)
assert.deepEqual(markFaults("a.ts", `"\u2012" + "555\u20120100"`), [])
assert.deepEqual(markFaults("a.ts", "\u6771\u4eac\u30fb\u5927\u962a"), [])

assert.ok(readsMarks("apps/web/index.html"))
assert.ok(readsMarks("apps/web/deck-view.html"))
assert.ok(readsMarks("apps/site/scripts/render-og-image.mjs"))
assert.ok(readsMarks("apps/site/public/favicon-art.svg"))
assert.ok(!readsMarks("apps/webby/index.html"))
assert.ok(readsMarks("apps/web/src/copy/aira-copy.ts"))
assert.ok(readsMarks("apps/site/src/site/site-metadata.ts"))
assert.ok(readsMarks("packages/taste/src/testing/part-samples/swatch.ts"))
assert.ok(!readsMarks("packages/taste/src/blocks/plan/agenda/block.test.ts"))
assert.ok(!readsMarks("packages/taste/files/cards/agenda.json"))
assert.ok(!readsMarks("packages/taste/files/verdicts/agenda/claude-opus-5-5.json"))
assert.ok(!readsMarks("packages/doom/src/layout/line-breaks.ts"))
assert.ok(!readsMarks("apps/api/src/doom/testing/heavy-slides.ts"))
assert.ok(readsMarks("packages/taste/src/testing/part-samples/progress-bar.ts"))
assert.ok(!readsMarks("apps/web/src/editor/shell/notice.png"))
