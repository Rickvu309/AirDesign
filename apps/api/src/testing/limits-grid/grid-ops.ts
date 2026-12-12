import { deckRoutes, doomRoutes, guestRoutes, presentRoutes, shareRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import type { Client as McpClient } from "@modelcontextprotocol/client"

import { ask } from "../harness.js"
import type { Person, SharingStack } from "../sharing-stack.js"
import { boxAt, type Corner, type Planted, textsOf } from "./grid-corners.js"

export type Ctx = {
  readonly stack: SharingStack
  readonly corner: Corner
  readonly planted: Planted
  readonly owner: Person
  readonly mcp: McpClient
  runId?: string | undefined
  template?: string | undefined
}

export type Op = { readonly name: string; readonly send: (c: Ctx) => Promise<unknown> }

const waited = { timeout: 900_000 }

export const run = (mcp: McpClient, deck: string, script: string) =>
  mcp.callTool({ name: "airdesign_execute", arguments: { deck, script } }, waited)

const ids = (count: number, from = 0) =>
  JSON.stringify(Array.from({ length: count }, (_, at) => `x:${String(at + from)}`))
const first = (c: Ctx) => JSON.stringify(c.planted.slides[0])

const agent = (name: string, script: (c: Ctx) => string): Op => ({
  name,
  send: async (c) => {
    const said = await run(c.mcp, c.planted.deck, script(c))
    const found = /"runId\\?":\\?"([^"\\]+)/u.exec(JSON.stringify(said))
    if (found !== null && c.runId === undefined) c.runId = found[1]
    return said
  },
})

const route = (name: string, send: (c: Ctx) => Promise<unknown>): Op => ({ name, send })

const pasted = (c: Ctx, value: (at: number, after: string) => object[]) => {
  let after: string | null = null
  const writes: object[] = []
  for (let at = 0; at < 40; at += 1) {
    after = doom.orderKeyBetween(after as never, null)
    writes.push(...value(at, after))
  }
  return c.stack.edit(c.owner, c.planted.deck, writes as never)
}

const undoRun = (redo: boolean) => (c: Ctx) =>
  c.runId === undefined
    ? Promise.resolve("no run")
    : c.mcp.callTool(
        { name: "airdesign_undo_run", arguments: { deck: c.planted.deck, runId: c.runId, ...(redo ? { redo } : {}) } },
        waited,
      )

export const ops: readonly Op[] = [
  route("open", (c) => c.stack.post(doomRoutes.open.path, { deck: c.planted.deck }, c.owner)),
  agent("get", (c) => `get({ target: ${first(c)} })`),
  agent("get-deck", () => "get({})"),
  agent("findings", (c) => `findings({ target: ${first(c)} })`),
  agent("findings-deck", () => "findings({})"),
  agent("find", () => `find({ query: "revenue" })`),
  agent("move-1", () => `move({ target: "x:0", box: { x: 300, y: 300 } })`),
  agent("move-100", () => `move({ targets: ${ids(100)}, box: { x: 20, y: 20 } })`),
  agent("update-text", () => `update({ target: "x:1", text: "Revenue grew 12%" })`),
  agent("resize", () => `update({ target: "x:2", box: { w: 700, h: 400 } })`),
  agent("insert-text", (c) => `insert({ parent: ${first(c)}, kind: "text", text: "Revenue grew 12%" })`),
  agent(
    "insert-block",
    (c) => `insert({ parent: ${first(c)}, kind: "block", block: "column", box: { x: 100, y: 100, w: 800, h: 500 } })`,
  ),
  agent("replace", () => `replace({ target: "x:3", kind: "text", text: "Revenue" })`),
  agent("group", () => `group({ targets: ${ids(2, 4)} })`),
  agent("restyle", () => "variables({ colors: { accent1: variables({}).colors.accent2 } })"),
  agent("remove-100", () => `remove({ targets: ${ids(100, 100)} })`),
  route("tab-edit", (c) =>
    c.stack.edit(c.owner, c.planted.deck, [{ node: "x:9", prop: "box", value: boxAt(77) }] as never),
  ),
  route("since", (c) => c.stack.post(doomRoutes.since.path, { deck: c.planted.deck, rev: 1 }, c.owner)),
  route("run-read", (c) =>
    c.runId === undefined
      ? Promise.resolve("no run")
      : c.stack.post(doomRoutes.run.path, { deck: c.planted.deck, run: c.runId }, c.owner),
  ),
  route("undo-run", undoRun(false)),
  route("redo-run", undoRun(true)),
  agent("copy-slide", (c) => `copy({ targets: [${first(c)}] })`),
  route("template-make", async (c) => {
    const made = (await c.stack.post(
      templateRoutes.make.path,
      { deck: c.planted.deck, keepImages: false },
      c.owner,
    )) as {
      readonly template?: { readonly template?: string }
    }
    c.template = made.template?.template
    return made
  }),
  route("template-use", (c) =>
    c.template === undefined
      ? Promise.resolve("no template")
      : c.stack.post(templateRoutes.use.path, { template: c.template }, c.owner),
  ),
  route("list", (c) => c.stack.post(deckRoutes.list.path, {}, c.owner)),
  agent("ungroup", () => `const made = group({ targets: ${ids(2, 10)} }); ungroup({ target: made })`),
  agent("move-across", () => `move({ target: "x:20", parent: "z:999" })`),
  agent("move-across-100", () => `move({ targets: ${ids(100, 200)}, parent: "z:999" })`),
  agent("move-hub", () => `move({ target: "h:0", box: { x: 600, y: 300 } })`),
  route("tab-paste", (c) =>
    pasted(c, (at, after) => [
      { node: `p:${String(at)}`, prop: "type", value: "shape" },
      { node: `p:${String(at)}`, prop: "parent", value: { id: c.planted.slides[0], at: after } },
      { node: `p:${String(at)}`, prop: "box", value: boxAt(at) },
      { node: `p:${String(at)}`, prop: "sizing", value: { w: "fixed", h: "hug" } },
      { node: `p:${String(at)}`, prop: "text", value: textsOf.styled() },
    ]),
  ),
  route("tab-undo-paste", (c) => pasted(c, (at) => [{ node: `p:${String(at)}`, prop: "parent", value: null }])),
  route("tab-redo-paste", (c) =>
    pasted(c, (at, after) => [
      { node: `p:${String(at)}`, prop: "parent", value: { id: c.planted.slides[0], at: after } },
    ]),
  ),
  route("tab-delete-joined", (c) =>
    c.stack.edit(c.owner, c.planted.deck, [{ node: "x:7", prop: "parent", value: null }] as never),
  ),
  agent("remove-joined", () => `remove({ targets: ["x:8"] })`),
  route("present", async (c) => {
    const link = (await c.stack.post(presentRoutes.link.path, { deck: c.planted.deck, on: true }, c.owner)) as {
      readonly token?: string
    }
    if (typeof link.token !== "string") return link
    return ask(c.stack.base, "GET", `${presentRoutes.fold.path}?token=${encodeURIComponent(link.token)}`)
  }),
  route("guest", async (c) => {
    await c.stack.post(shareRoutes.link.path, { deck: c.planted.deck, access: "everyone", role: "can-view" }, c.owner)
    return ask(c.stack.base, "GET", `${guestRoutes.fold.path}?deck=${encodeURIComponent(c.planted.deck)}`)
  }),
  agent("screenshot", (c) => `screenshot({ target: ${first(c)} })`),
]
