import { describe, expect, it, vi } from "vitest"
import { airaChat } from "./aira-loop"
import { asking, call, deck, edit, edited, ended, scripted, stop } from "./testing/aira-loop-script"

const slides = Array.from({ length: 11 }, (_, at) => `m0uu26dia9rz:${String(at + 1)}`)
const asked = "Make an 11-slide working deck for the VP of Customer Operations and Finance."
const built = { lines: [ended([{ type: "text", text: "The 11-slide deck is built." }])] }
const jpeg = "/9j/4AAQSkZJRgABAQ=="
const overlap = { code: "overlap", note: "Its words and the rule overlap; move one clear of the other." }

const builds = slides.map((_, at) => ({ lines: [ended([call(`build-${String(at)}`, edit, { deck, script: "" })])] }))

function marked(changed: readonly string[]) {
  return new Map(changed.map((slide) => [slide, "2:1"]))
}

function landed(rev: number) {
  return { structuredContent: { ok: true, deck, rev, runId: "run-1" } }
}

function read(slide: string, title: string | undefined, problems: readonly unknown[] = []) {
  return { structuredContent: { ok: true, result: { id: slide, kind: "slide", problems, title, blank: false } } }
}

function check(id: string, slide: string) {
  return { lines: [ended([call(id, "airdesign_plan", { check: slide, slide })])] }
}

function checked(slide: string) {
  return {
    structuredContent: { ok: true, result: { id: slide, kind: "slide", problems: [] }, screenshots: [slide] },
    content: [{ type: "image", data: jpeg, mimeType: "image/jpeg" }],
  }
}

describe("slides Aira changes without a plan", () => {
  it("checks every changed slide before the reply ends, then reviews and counts what is left", async () => {
    const reads = slides.map((slide, at) =>
      read(slide, at === 4 ? undefined : `Slide ${String(at + 1)} title`, at === 2 ? [overlap] : []),
    )
    const checkedSlides = slides.slice(0, 9)
    const link = scripted(
      [
        ...builds,
        built,
        ...checkedSlides.map((slide, at) => check(`check-${String(at)}`, slide)),
        built,
        built,
        { lines: [ended([{ type: "text", text: "{}" }])] },
      ],
      [...slides.map((_, at) => landed(at + 2)), ...reads, ...checkedSlides.map(checked)],
    )
    const consulted: unknown[] = []
    const { done, shown } = await asking(airaChat(deck), asked, link, {
      captureReview: async ({ groups }) => groups.map(() => jpeg),
      changedSlides: async (runs, rev) => {
        consulted.push([runs, rev])
        return marked(slides)
      },
    })

    expect(consulted).toEqual([[["run-1"], 12]])
    expect(link.toolsSent()).toEqual([...Array.from({ length: 11 + 11 + 9 }, () => edit), stop])
    const preread = link.sent.filter((sent) => sent.path === "/mcp").slice(11, 22)
    for (const [at, sent] of preread.entries())
      expect(sent.body).toMatchObject({
        params: { arguments: { deck, script: expect.stringContaining(`get({ target: "${slides[at] ?? ""}" })`) } },
      })
    expect(preread[0]?.body).not.toMatchObject({
      params: { arguments: { script: expect.stringContaining("screenshot") } },
    })

    const scripts = link.sent
      .filter((sent) => sent.path === "/mcp")
      .map((sent) => (sent.body.params as { arguments: { script?: string } }).arguments.script ?? "")
    vi.stubGlobal("get", () => ({
      id: slides[0],
      kind: "slide",
      problems: [],
      children: ["m0uu26dia9rz:2"],
      nodes: [{ text: "Body" }, { role: "title", text: "Support SLA holds\nthrough January" }],
    }))
    const shot = vi.fn()
    vi.stubGlobal("screenshot", shot)
    for (const script of [scripts[11], scripts[22]])
      expect((0, eval)(script ?? "")).toEqual({
        id: slides[0],
        kind: "slide",
        problems: [],
        blank: false,
        title: "Support SLA holds\nthrough January",
      })
    expect(shot).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()

    const first = shown.find((chat) => chat.exchanges[0]?.run !== undefined)?.exchanges[0]?.run
    expect(first?.brief).toMatchObject({ answer: asked })
    expect(first?.rows).toHaveLength(11)
    expect(first?.rows[0]).toEqual({
      key: slides[0],
      job: "Changed slide",
      title: "Slide 1 title",
      slide: slides[0],
      state: "checking",
      attempts: 0,
      problems: [],
      looked: false,
    })
    expect(first?.rows[2]?.problems).toEqual([overlap.note])
    expect(first?.rows[4]?.title).toBe("Untitled slide")

    const turns = link.turnsSent()
    expect(turns[12]?.at(-1)).toEqual({
      role: "user",
      content: `Rows ${slides.join(", ")} are not checked. Check them, or leave them with a reason.`,
    })
    expect(turns[22]?.at(-1)).toEqual({
      role: "user",
      content: `Rows ${slides.slice(9).join(", ")} are not checked. Check them, or leave them with a reason.`,
    })
    expect(turns).toHaveLength(24)
    expect(link.sent.filter(({ body }) => "review" in body)).toHaveLength(1)

    const exchange = done.exchanges[0]
    expect(exchange?.end).toBe("done")
    expect(exchange?.continuations).toBe(2)
    expect(exchange?.steps).toContainEqual({ kind: "review", state: "done", fixes: 0 })
    expect(exchange?.run?.rows.map(({ state }) => state)).toEqual([
      ...Array.from({ length: 9 }, () => "done"),
      "left",
      "left",
    ])
    expect(exchange?.run?.rows.slice(9).map(({ reason }) => reason)).toEqual(["not finished", "not finished"])
    expect(exchange?.run?.rows.slice(0, 9).every(({ looked }) => looked)).toBe(true)
  })

  it("ends a one-slide edit as today, with no check", async () => {
    const link = scripted([builds[0] ?? built, built], [edited])
    const { done } = await asking(airaChat(deck), "Retitle slide 1", link, {
      changedSlides: async () => marked(slides.slice(0, 1)),
    })
    expect(link.toolsSent()).toEqual([edit, stop])
    expect(link.turnsSent()).toHaveLength(2)
    expect(done.exchanges[0]).toMatchObject({ end: "done" })
    expect(done.exchanges[0]).not.toHaveProperty("run")
  })

  it("skips slides that are gone by the time they are checked", async () => {
    const link = scripted(
      [builds[0] ?? built, built],
      [edited, read(slides[0] ?? "", "Kept"), { structuredContent: { ok: false, refusal: "dead" }, isError: true }],
    )
    const { done } = await asking(airaChat(deck), asked, link, {
      changedSlides: async () => marked(slides.slice(0, 2)),
    })
    expect(link.turnsSent()).toHaveLength(2)
    expect(done.exchanges[0]).toMatchObject({ end: "done" })
    expect(done.exchanges[0]).not.toHaveProperty("run")
  })
})
