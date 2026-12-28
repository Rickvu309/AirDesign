import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import * as kit from "./testing/offline-tabs.js"

const named = (value: string): doom.Write => ({ node: kit.card, prop: "name", value })
const faded = (value: number): doom.Write => ({ node: kit.card, prop: "opacity", value })

async function opened() {
  const { mine, theirs, remote, inFlight } = await kit.tabs(kit.start)
  const lands = async (run: string, ...writes: readonly doom.Write[]) => {
    const author: doom.Author = { kind: "agent", id: "aira", run }
    for (const edit of [
      { once: `${run}-1`, author, phase: "start", writes },
      { once: `${run}-2`, author, phase: "stop", writes: [] },
    ] as const)
      expect((await remote.edit({ deck: "replay", edit })).ok).toBe(true)
  }
  const runs = async (run: string, ...writes: readonly doom.Write[]) => {
    await lands(run, ...writes)
    await mine.catchUp()
  }
  const undoes = async (run: string) => {
    const undone = await mine.undoRun(run)
    expect(await mine.sync()).toEqual({ ok: true })
    return undone.ok
  }
  const hand = async (x: number) => {
    expect(mine.push(kit.nudge(x)).ok).toBe(true)
    await mine.sync()
  }
  return { mine, theirs, inFlight, lands, runs, undoes, hand, x: () => kit.xOf(mine.view()) }
}

describe("Undo on a run that was written over a run undone since", () => {
  it("never brings back the value of the run undone first", async () => {
    const { runs, undoes, x } = await opened()
    await runs("run-1", ...kit.nudge(10), named("One"))
    await runs("run-2", ...kit.nudge(20))
    expect(await undoes("run-1")).toBe(true)
    expect(x()).toBe(20)
    expect(await undoes("run-2")).toBe(true)
    expect(x()).toBe(0)
  })

  it("goes back past two undone runs to the person's own value", async () => {
    const { runs, undoes, hand, x } = await opened()
    await hand(5)
    await runs("run-1", ...kit.nudge(10), named("One"))
    await runs("run-2", ...kit.nudge(20), faded(0.5))
    await runs("run-3", ...kit.nudge(30))
    for (const run of ["run-1", "run-2", "run-3"]) expect(await undoes(run)).toBe(true)
    expect(x()).toBe(5)
  })

  it("never brings it back when the new run landed before the Undo was saved", async () => {
    const { inFlight, lands, runs, undoes, x } = await opened()
    await runs("run-1", ...kit.nudge(10))
    inFlight.before = () => lands("run-2", ...kit.nudge(20))
    expect(await undoes("run-1")).toBe(true)
    expect(x()).toBe(20)
    expect(await undoes("run-2")).toBe(true)
    expect(x()).toBe(0)
  })

  it("never brings it back in a file opened after both runs", async () => {
    const { theirs, runs, undoes, x } = await opened()
    await runs("run-1", ...kit.nudge(10), named("One"))
    await runs("run-2", ...kit.nudge(20))
    await undoes("run-1")
    await theirs.catchUp()
    expect((await theirs.undoRun("run-2")).ok).toBe(true)
    expect(kit.xOf(theirs.view())).toBe(0)
    expect(x()).toBe(20)
  })

  it("keeps the person's value that came between the two runs", async () => {
    const { runs, undoes, hand, x } = await opened()
    await runs("run-1", ...kit.nudge(10), named("One"))
    await hand(70)
    await runs("run-2", ...kit.nudge(20))
    await undoes("run-1")
    await undoes("run-2")
    expect(x()).toBe(70)
  })

  it("brings the first run's value back when that run was redone", async () => {
    const { mine, runs, undoes, x } = await opened()
    await runs("run-1", ...kit.nudge(10), named("One"))
    await runs("run-2", ...kit.nudge(20))
    await undoes("run-1")
    expect(mine.redo().ok).toBe(true)
    await mine.sync()
    await undoes("run-2")
    expect(x()).toBe(10)
  })

  it("says it cannot redo a run whose whole change a newer run covered before the Undo was saved", async () => {
    const { mine, inFlight, lands, runs, undoes, x } = await opened()
    await runs("run-1", ...kit.nudge(10))
    inFlight.before = () => lands("run-2", ...kit.nudge(20))
    await undoes("run-1")
    expect(mine.view().runs.get("run-1")?.undone).toBe(true)
    expect(mine.redo()).toEqual({ ok: false, reason: "nothing" })
    expect(await mine.redoRun("run-1")).toEqual({ ok: false, reason: "changed", changed: [] })
    expect(x()).toBe(20)
  })

  it("never brings it back when another person's edit lands before the Undo is saved", async () => {
    const { theirs, inFlight, runs, undoes, x } = await opened()
    await runs("run-1", ...kit.nudge(10), named("One"))
    await runs("run-2", ...kit.nudge(20))
    await undoes("run-1")
    inFlight.before = async () => {
      await theirs.catchUp()
      expect(theirs.push([faded(0.5)]).ok).toBe(true)
      expect(await theirs.sync()).toEqual({ ok: true })
    }
    expect(await undoes("run-2")).toBe(true)
    expect(x()).toBe(0)
  })

  it("never brings it back through a run between them that was undone earlier", async () => {
    const { runs, undoes, x } = await opened()
    await runs("run-1", ...kit.nudge(10), named("One"))
    await runs("run-2", ...kit.nudge(20))
    await undoes("run-2")
    await runs("run-3", ...kit.nudge(30))
    await undoes("run-1")
    await undoes("run-3")
    expect(x()).toBe(0)
  })

  it("keeps what an undone run left in place because the person changed its layer", async () => {
    const { mine, runs, undoes } = await opened()
    const made = doom.nodeId("agent:1")
    const place = (at: number): doom.Write => ({ node: made, prop: "box", value: kit.placed(at) })
    await runs(
      "run-1",
      { node: made, prop: "type", value: "shape" },
      { node: made, prop: "parent", value: kit.at(kit.slide) },
      place(15),
      named("One"),
    )
    expect(mine.push([{ node: made, prop: "opacity", value: 0.5 }]).ok).toBe(true)
    await mine.sync()
    await undoes("run-1")
    await runs("run-2", place(20))
    await undoes("run-2")
    expect(doom.propOf(mine.view().nodes.get(made), "box")?.x).toBe(15)
  })

  it("lands one Undo for two quick presses", async () => {
    const { mine, runs, undoes, x } = await opened()
    await runs("run-1", ...kit.nudge(10), named("One"))
    await runs("run-2", ...kit.nudge(20))
    await undoes("run-1")
    const both = await Promise.all([mine.undoRun("run-2"), mine.undoRun("run-2")])
    expect(both.map(({ ok }) => ok)).toEqual([true, false])
    await mine.sync()
    expect(mine.redo().ok).toBe(true)
    expect(x()).toBe(20)
  })
})

describe("Undo on an older run after Undo on a newer one put a value back", () => {
  it("keeps another person's value", async () => {
    const { mine, theirs, runs, undoes, x } = await opened()
    await runs("run-1", ...kit.nudge(10), named("One"))
    await theirs.catchUp()
    expect(theirs.push(kit.nudge(77)).ok).toBe(true)
    await theirs.sync()
    await mine.catchUp()
    await runs("run-2", ...kit.nudge(20))
    await undoes("run-2")
    await undoes("run-1")
    expect(x()).toBe(77)
  })

  it("keeps the value of a run in between", async () => {
    const { runs, undoes, x } = await opened()
    await runs("run-1", ...kit.nudge(10), named("One"))
    await runs("run-2", ...kit.nudge(20))
    await runs("run-3", ...kit.nudge(30))
    await undoes("run-3")
    await undoes("run-1")
    expect(x()).toBe(20)
  })
})
