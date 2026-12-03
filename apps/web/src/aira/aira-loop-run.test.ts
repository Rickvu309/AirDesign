import { airaRoutes, readTurn, screenshotsIn } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"
import { airaChat } from "./aira-loop"
import { asking, call, deck, edit, ended, scripted } from "./testing/aira-loop-script"

const brief = { audience: "Board", answer: "Growth is on plan", style: "Quiet" }
const rows = [
  { key: "s1", job: "results", title: "Revenue is on plan" },
  { key: "s2", job: "drivers", title: "Renewals drove growth" },
  { key: "s3", job: "outlook", title: "Margins will recover" },
]
const slide = "s:256"
const plan = (id: string, input: Record<string, unknown>) => ({ lines: [ended([call(id, "airdesign_plan", input)])] })
const check = (id: string, key = "s1") => plan(id, { check: key, slide })
const finished = { lines: [ended([{ type: "text", text: "Done" }])] }
const earlyFinishes = [finished, finished]
const jpeg = "/9j/4AAQSkZJRgABAQ=="

function checked(problems: readonly { code: string; note: string }[], slideId = slide) {
  return {
    structuredContent: { ok: true, result: { id: slideId, kind: "slide", problems }, screenshots: [slideId] },
    content: [{ type: "image", data: jpeg, mimeType: "image/jpeg" }],
  }
}

describe("Aira's Run", () => {
  it("plans, checks, repairs and leaves rows using the shared tools", async () => {
    const problem = { code: "off-slide", note: "Move the title onto the slide." }
    const link = scripted(
      [
        plan("plan", { brief, rows }),
        check("first"),
        check("second"),
        plan("leave", { leave: "s3", reason: "No forecast" }),
        ...earlyFinishes,
      ],
      [checked([problem]), checked([])],
    )
    const { done, shown } = await asking(airaChat(deck), "Build the board update", link)
    const states = shown.map((chat) => chat.exchanges[0]?.run?.rows.map((row) => row.state))
    expect(states).toContainEqual(["planned", "planned", "planned"])
    expect(states).toContainEqual(["checking", "planned", "planned"])
    expect(done.exchanges[0]?.run?.rows).toMatchObject([
      { key: "s1", slide, state: "done", attempts: 1, looked: true, problems: [] },
      { key: "s2", state: "left", reason: "not finished", attempts: 0, looked: false },
      { key: "s3", state: "left", reason: "No forecast", looked: false },
    ])
    expect(shown.some((chat) => chat.exchanges[0]?.run?.rows[0]?.problems?.includes(problem.note))).toBe(true)
    expect(link.toolsSent()).toEqual([edit, edit])
    expect(done.exchanges[0]?.end).toBe("done")
    expect(link.turnsSent().at(-1)?.at(-1)).toEqual({
      role: "user",
      content: "Row s2 is not checked. Check it, or leave it with a reason.",
    })
    expect(link.sent.find((sent) => sent.path === "/mcp")?.body).toMatchObject({
      params: {
        arguments: {
          deck,
          script: expect.stringContaining('get({ target: "s:256" })'),
        },
      },
    })
    expect(link.turnsSent()[2]?.at(-1)).toMatchObject({
      content: [
        {
          tool_use_id: "first",
          content: [
            { type: "text", text: expect.stringContaining(problem.note) },
            { type: "image", source: { data: jpeg } },
          ],
        },
      ],
    })
  })

  it("keeps pushing unchecked rows while each push checks one, and leaves them after a push that checks none", async () => {
    const link = scripted(
      [
        plan("plan", { brief, rows }),
        finished,
        check("first", "s1"),
        finished,
        plan("second", { check: "s2", slide: "s:300" }),
        finished,
        finished,
      ],
      [checked([]), checked([], "s:300")],
    )
    const { done } = await asking(airaChat(deck), "Build the board update", link)
    expect(link.turnsSent()).toHaveLength(7)
    expect(done.exchanges[0]?.run?.rows).toMatchObject([
      { key: "s1", state: "done" },
      { key: "s2", state: "done" },
      { key: "s3", state: "left", reason: "not finished" },
    ])
    expect(done.exchanges[0]?.end).toBe("done")
  })

  it("keeps progress by row key and refuses to move a done row", async () => {
    const revised = [rows[0], { ...rows[2], title: "The forecast is missing" }, rows[1]]
    const link = scripted(
      [
        plan("plan", { brief, rows }),
        check("check"),
        plan("leave", { leave: "s3", reason: "No forecast" }),
        plan("revise", { brief, rows: revised }),
        plan("move", { brief, rows: [...revised].reverse() }),
        plan("undo-check", { leave: "s1", reason: "Changed my mind" }),
        ...earlyFinishes,
      ],
      [checked([])],
    )
    const { done } = await asking(airaChat(deck), "Build the board update", link)
    expect(done.exchanges[0]?.run?.rows).toMatchObject([
      { key: "s1", slide, state: "done", looked: true },
      { key: "s3", title: "The forecast is missing", state: "left", reason: "No forecast" },
      { key: "s2", state: "left", reason: "not finished" },
    ])
    for (const [index, id] of [
      [5, "move"],
      [6, "undo-check"],
    ] as const) {
      expect(link.turnsSent()[index]?.at(-1)).toMatchObject({ content: [{ tool_use_id: id, is_error: true }] })
    }
  })

  it.each([
    { fields: { screenshotStatus: "no-painter" }, state: "done", attempts: 0 },
    { fields: {}, state: "checking", attempts: 1 },
    {
      fields: { screenshotStatus: "no-painter", result: { id: slide, kind: "slide", measured: false, problems: [] } },
      state: "checking",
      attempts: 1,
    },
  ])("handles missing screenshots and measurements with $fields", async ({ fields, state, attempts }) => {
    const link = scripted(
      [plan("plan", { brief, rows }), check("check"), finished, { status: 502, body: {} }],
      [{ structuredContent: { ok: true, result: { id: slide, kind: "slide", problems: [] }, ...fields } }],
    )
    const { done } = await asking(airaChat(deck), "Build the board update", link)
    expect(done.exchanges[0]?.run?.rows[0]).toMatchObject({ state, attempts, looked: false })
  })

  it("keeps a row checking if the screenshot does not fit in the model turn", async () => {
    const answer = checked([])
    const link = scripted(
      [plan("plan", { brief, rows }), check("check"), finished, { status: 502, body: {} }],
      [{ ...answer, content: [{ type: "image", data: "a".repeat(730_004), mimeType: "image/jpeg" }] }],
    )
    const { done } = await asking(airaChat(deck), "Build the board update", link)
    expect(done.exchanges[0]?.run?.rows[0]).toMatchObject({ state: "checking", attempts: 1, looked: false })
    expect(link.turnsSent()[2]?.at(-1)).toMatchObject({
      content: [{ content: expect.stringContaining("did not fit") }],
    })
  })

  it("sends every screenshot when one turn checks two rows", async () => {
    const secondSlide = "s:257"
    const link = scripted(
      [
        plan("plan", { brief, rows }),
        {
          lines: [
            ended([
              call("first", "airdesign_plan", { check: "s1", slide }),
              call("second", "airdesign_plan", { check: "s2", slide: secondSlide }),
            ]),
          ],
        },
        finished,
        { status: 502, body: {} },
      ],
      [checked([]), checked([], secondSlide)],
    )
    const { done } = await asking(airaChat(deck), "Build the board update", link)
    const sent = link.sent.filter((one) => one.path === airaRoutes.turn.path).at(2)
    const turn = readTurn(sent?.body)
    expect(turn.ok && screenshotsIn(turn.messages)).toHaveLength(2)
    expect(done.exchanges[0]?.run?.rows).toMatchObject([
      { key: "s1", state: "done", looked: true },
      { key: "s2", state: "done", looked: true },
      { key: "s3", state: "planned", looked: false },
    ])
    expect(link.turnsSent()[2]?.at(-1)).toMatchObject({
      content: [
        {
          tool_use_id: "first",
          content: [expect.objectContaining({ type: "text" }), expect.objectContaining({ type: "image" })],
        },
        {
          tool_use_id: "second",
          content: [expect.objectContaining({ type: "text" }), expect.objectContaining({ type: "image" })],
        },
      ],
    })
  })

  it("waits for the complete model turn before creating the Run", async () => {
    const link = scripted(
      [{ lines: [{ type: "tool", id: "plan", name: "airdesign_plan" }] }, { status: 502, body: {} }],
      [],
    )
    const { done } = await asking(airaChat(deck), "Build the board update", link)
    expect(done.exchanges[0]).toMatchObject({ end: "failed", steps: [] })
    expect(done.exchanges[0]).not.toHaveProperty("run")
    expect(link.toolsSent()).toEqual([])
  })

  it("tells Aira to fix or leave a row on its third failed check", async () => {
    const problem = { code: "off-slide", note: "Move the title onto the slide." }
    const link = scripted(
      [
        plan("plan", { brief, rows: rows.slice(0, 1) }),
        check("one"),
        check("two"),
        check("three"),
        check("fixed"),
        finished,
      ],
      [checked([problem]), checked([problem]), checked([problem]), checked([])],
    )
    const { done } = await asking(airaChat(deck), "Build the board update", link)
    expect(link.turnsSent()[4]?.at(-1)).toMatchObject({
      content: [
        {
          content: [
            { text: expect.stringContaining("Fix the row before checking again, or leave it with a reason.") },
            { type: "image" },
          ],
        },
      ],
    })
    expect(done.exchanges[0]?.run?.rows[0]).toMatchObject({ state: "done", attempts: 3 })
  })

  it("sends a single fresh review and requires flagged rows to be checked again", async () => {
    const lines = [ended([{ type: "text", text: '{"s1":["Make revenue the focal point."]}' }])]
    const link = scripted(
      [plan("plan", { brief, rows: rows.slice(0, 1) }), check("first"), finished, { lines }, check("fixed"), finished],
      [checked([]), checked([])],
    )
    const { done, shown } = await asking(airaChat(deck), "Build the board update", link, {
      captureReview: async () => [jpeg],
    })
    const review = link.sent.filter(({ body }) => "review" in body)
    expect(review).toHaveLength(1)
    expect(review[0]?.body).toEqual({
      deck,
      ask: expect.any(String),
      review: {
        brief,
        rows: [{ key: "s1", title: rows[0]?.title }],
        batches: [
          { keys: ["s1"], image: { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg } } },
        ],
      },
    })
    expect(link.turnsSent()[4]?.at(-1)).toMatchObject({
      role: "user",
      content: expect.stringContaining("s1: Make revenue the focal point."),
    })
    expect(shown.some((chat) => chat.exchanges[0]?.run?.rows[0]?.state === "checking")).toBe(true)
    expect(done.exchanges[0]).toMatchObject({
      end: "done",
      steps: expect.arrayContaining([{ kind: "review", state: "done", fixes: 1 }]),
      run: { rows: [{ key: "s1", state: "done", looked: true }] },
    })
  })

  it.each([
    { old: { structuredContent: { ok: true, result: { id: slide, kind: "slide", problems: [] } } }, bound: slide },
    { old: { structuredContent: { ok: false, refusal: "dead" }, isError: true }, bound: "s:300" },
  ])("binds a row to a new slide only once its first slide is gone", async ({ old, bound }) => {
    const problem = { code: "off-slide", note: "Move the title onto the slide." }
    const link = scripted(
      [
        plan("plan", { brief, rows: rows.slice(0, 2) }),
        check("first"),
        plan("owned", { check: "s2", slide }),
        plan("rebuilt", { check: "s1", slide: "s:300" }),
        finished,
        { status: 502, body: {} },
      ],
      [checked([problem]), old, checked([], "s:300")],
    )
    const { done } = await asking(airaChat(deck), "Build the board update", link)
    const scripts = link.sent
      .filter((sent) => sent.path === "/mcp")
      .map((sent) => (sent.body.params as { arguments: { script?: string } }).arguments.script ?? "")
    expect(scripts[1]).toContain(`get({ target: "${slide}" })`)
    expect(scripts[1]).not.toContain("screenshot")
    expect(done.exchanges[0]?.run?.rows[0]).toMatchObject({ key: "s1", slide: bound })
    const owned = link.turnsSent()[3]?.at(-1)
    expect(owned).toMatchObject({ content: [{ tool_use_id: "owned", is_error: true }] })
    const rebuilt = link.turnsSent()[4]?.at(-1)
    expect(JSON.stringify(rebuilt).includes('"is_error":true')).toBe(bound === slide)
    expect(scripts).toHaveLength(bound === slide ? 2 : 3)
  })

  it("reopens a done row when a later edit changes its slide", async () => {
    const other = "s:400"
    const edits = (id: string) => ({ lines: [ended([call(id, edit, { deck, script: "" })])] })
    const landed = (rev: number) => ({ structuredContent: { ok: true, deck, rev, runId: "run-1" } })
    const marks = [
      new Map([[slide, "4:3"]]),
      new Map([
        [slide, "4:3"],
        [other, "7:2"],
      ]),
      new Map([
        [slide, "8:3"],
        [other, "7:2"],
      ]),
    ]
    const consulted: unknown[] = []
    const link = scripted(
      [
        plan("plan", { brief, rows: rows.slice(0, 1) }),
        check("first"),
        edits("elsewhere"),
        edits("same-slide"),
        finished,
        check("again"),
        finished,
      ],
      [checked([]), landed(7), landed(8), checked([])],
    )
    const { done, shown } = await asking(airaChat(deck), "Build the board update", link, {
      changedSlides: async (runs, rev) => {
        consulted.push([runs, rev])
        return marks[consulted.length - 1] ?? new Map()
      },
    })
    expect(consulted).toEqual([
      [[], 0],
      [["run-1"], 7],
      [["run-1"], 8],
    ])
    const states = shown.map((chat) => chat.exchanges[0]?.run?.rows[0]?.state)
    expect(states.lastIndexOf("checking")).toBeGreaterThan(states.indexOf("done"))
    expect(link.turnsSent()[5]?.at(-1)).toEqual({
      role: "user",
      content: "Row s1 is not checked. Check it, or leave it with a reason.",
    })
    expect(done.exchanges[0]).toMatchObject({
      end: "done",
      run: { rows: [{ key: "s1", slide, state: "done", looked: true }] },
    })
  })

  it("finishes immediately when the reviewer finds nothing", async () => {
    const link = scripted(
      [
        plan("plan", { brief, rows: rows.slice(0, 1) }),
        check("checked"),
        finished,
        { lines: [ended([{ type: "text", text: "{}" }])] },
      ],
      [checked([])],
    )
    const { done } = await asking(airaChat(deck), "Build the board update", link, { captureReview: async () => [jpeg] })
    expect(link.turnsSent()).toHaveLength(4)
    expect(done.exchanges[0]).toMatchObject({
      end: "done",
      steps: expect.arrayContaining([{ kind: "review", state: "done", fixes: 0 }]),
    })
  })
})
