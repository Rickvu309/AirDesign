import assert from "node:assert/strict"
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { scoreArm, writeScore } from "./aira-eval/score.mjs"
import { tally } from "./aira-eval/tally.mjs"

const fixture = fileURLToPath(new URL("./aira-eval/fixtures/scorer/", import.meta.url))

test("scores a cut-off exchange that said it finished with a missing slide and a blank slide", () => {
  const { metrics, runs } = scoreArm(fixture, ["example"])
  assert.equal(runs.length, 1)
  assert.equal(metrics.L1.value, 0)
  assert.equal(metrics.L2.value, 1)
  assert.equal(metrics.D1.value, 0.5)
  assert.equal(metrics.D4.value, 0.5)
  assert.equal(metrics.L5.usdPerCheckedSlide.p50, 0.03)
  assert.equal(metrics.L5.secondsPerCheckedSlide.p90, 6.9)
  assert.equal(metrics.C1.seconds.p50, 1)
  assert.equal(metrics.C2.value, 2)
  assert.equal(runs[0].stopReason, "max_tokens")
})

test("retains exact content per slide and counts a left row with a reason as accounted for", () => {
  const { metrics } = scoreArm(fixture, ["restyle"])
  assert.equal(metrics.L1.value, 1)
  assert.equal(metrics.L2.value, 0)
  assert.equal(metrics.L4.value, 2 / 3)
  assert.equal(metrics.D1.measured, 1)
  assert.equal(metrics.C2.value, 0)
  assert.equal(metrics.L5.usdPerCheckedSlide.count, 0)
})

test("leaves a run the model refused out of every metric", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "aira-eval-refused-"))
  try {
    cpSync(path.join(fixture, "example"), path.join(folder, "example"), { recursive: true })
    const refused = [{ id: "t", request: null, started: null, ended: null, outcome: "released", chargeUsd: 0 }]
    writeFileSync(path.join(folder, "example", "turns.json"), JSON.stringify(refused))
    const { metrics } = scoreArm(folder)
    assert.equal(metrics.count, 0)
    assert.equal(metrics.unanswered, 1)
    assert.equal(metrics.D1.denominator, 0)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test("unblinds each packet, uses independent pairs for the sign test, and counts action titles", () => {
  const pairs = Array.from({ length: 7 }, (_, index) => ({
    pair: `pair-${index}`,
    brief: "warehouse-review",
    left: 0,
    right: 1,
    slideCounts: [12, 11],
  }))
  const key = {
    arms: ["a", "b"],
    packets: [
      { packet: 1, pairs },
      { packet: 2, pairs: pairs.map((pair) => ({ ...pair, left: 1, right: 0 })) },
    ],
  }
  const verdicts = pairs.flatMap(({ pair }, i) => [
    { packet: 1, pair, choice: i === 6 ? "tie" : "left" },
    { packet: 2, pair, choice: i === 6 ? "left" : "right" },
  ])
  const titles = [
    { packet: 1, pair: "pair-0", left: [1, 3, 12], right: [1] },
    { packet: 2, pair: "pair-0", left: [1], right: [1, 3, 12] },
  ]
  const result = tally(key, verdicts, titles)
  assert.deepEqual(result.D2.consensus, { wins: 6, losses: 0, ties: 1, p: 0.03125 })
  assert.equal(result.D2.disagreements, 1)
  assert.deepEqual(result.D3.byPacket[2][0], { passed: 3, total: 12, share: 0.25 })
  assert.throws(() => tally(key, [...verdicts, verdicts[0]]), /duplicate verdict/)
})

test("writes the same run count to the markdown and JSON scoreboards", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "aira-score-"))
  try {
    const markdown = writeScore(fixture, folder)
    const json = JSON.parse(readFileSync(path.join(folder, "scoreboard.json"), "utf8"))
    assert.match(markdown, /\| All briefs \| 2 \|/)
    assert.equal(json.metrics.count, 2)
    assert.equal(json.metrics.chargeUsd.p50, 0.015)
    assert.equal(readFileSync(path.join(folder, "scoreboard.md"), "utf8"), markdown)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
