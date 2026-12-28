import { expect, it } from "vitest"
import { airaChat } from "./aira-loop"
import { pastTries } from "./aira-past-tries"
import { asking, call, deck, edit, ended, scripted } from "./testing/aira-loop-script"

const film = (beats: number) => ({
  structuredContent: { ok: true, deck, rev: 1, result: { name: "Launch", shots: [{ id: "s:3", beats }] } },
})
const landed = { structuredContent: { ok: true, deck, rev: 2, runId: "run-1" } }
const refusal = (reason: string) => ({ structuredContent: { ok: false, refusal: reason }, isError: true })
const making = 'const a = insert({ kind: "shot", name: "Pin" })\ninsert({ parent: a, kind: "text", name: "Title" })'
const touch = 'const words = "a b".split(" ")\nfor (const each of words) if (each) update("n:1", { fontSize: 90 })'
const said = { lines: [ended([{ type: "text", text: "Your video is ready." }])] }

async function turn(
  scripts: readonly string[],
  answers: readonly Record<string, unknown>[],
  { product = "motion", beats = 0 }: { product?: "motion" | "deck"; beats?: number } = {},
) {
  const calls = scripts.map((script, at) => call(`call-${String(at)}`, edit, { deck, script }))
  const link = scripted(
    [...calls.map((each) => ({ lines: [ended([each])] })), said],
    [...(product === "motion" ? [film(beats)] : []), ...answers],
  )
  const { done } = await asking(airaChat(deck), "Make it", link, { product })
  return done
}

const states = async (...asked: Parameters<typeof turn>) =>
  (await turn(...asked)).exchanges[0]?.steps.flatMap((step) => (step.kind === "tool" ? [step.state] : []))

it("says nothing of a last touch that was refused on a video she just made", async () => {
  expect(await states([making, touch], [landed, refusal("field")])).toEqual(["done"])
  expect(await states([making, 'animate("n:1", [])'], [landed, refusal("dead")])).toEqual(["done"])
  expect(await states([making, `${touch}\nscreenshot()`], [landed, refusal("field")])).toEqual(["done"])
})

it.each([
  ["a shot is missing", 'insert({ kind: "shot", name: "Sew" })', "field"],
  ["a shot stays that should go", 'remove("s:4")', "dead"],
  ["another shape was asked", 'format({ to: "9:16" })', "field"],
  ["the music was asked", 'variables({ music: "calm" })', "field"],
  ["the person changed that layer", touch, "person-protected"],
  ["a change of words was lost", 'update("n:1", { text: "Free until June" })', "field"],
  ["the connection was lost", touch, "unreached"],
  ["the account is full", touch, "full"],
])("still says it when %s", async (_why, last, reason) => {
  expect(await states([making, last], [landed, refusal(reason)])).toEqual(["done", "refused"])
})

it("still says it when nothing landed, when the video was there before, and in a deck", async () => {
  expect(await states([touch, touch], [refusal("field"), refusal("field")])).toContain("refused")
  expect(await states([making, touch], [landed, refusal("field")], { beats: 8 })).toEqual(["done", "refused"])
  expect(await states([making, touch], [landed, refusal("field")], { product: "deck" })).toEqual(["done", "refused"])
})

it("still says it when the person asked for more meanwhile", async () => {
  const done = await turn([making, touch], [landed, refusal("person-protected")])
  const [exchange] = done.exchanges
  const [first, second] = exchange!.steps.filter((step) => step.kind === "tool")
  const tried = { ...second!, refusal: "field" }
  const more = { kind: "added" as const, text: "and make it red" }
  expect(pastTries({ ...done, exchanges: [{ ...exchange!, steps: [first!, tried] }] })).toEqual([tried.id])
  expect(pastTries({ ...done, exchanges: [{ ...exchange!, steps: [first!, more, tried] }] })).toEqual([])
})
