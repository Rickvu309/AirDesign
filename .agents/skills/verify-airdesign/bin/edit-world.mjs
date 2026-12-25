const deckName = "storm"
const json = (raw) => JSON.parse(JSON.stringify(raw))

export const offlineError = () => new TypeError("offline")

function bridge(world, gate) {
  const server = () => world.server
  const answer = (route, raw) => {
    const stamp = world.S.catalog.stampFormat ?? ((body) => body)
    return gate.code.catalog.doomRoutes[route].result(json(stamp(raw)))
  }
  const opened = (raw) => (raw.ok ? { ...raw, fold: world.S.doom.foldToJson(raw.fold) } : raw)
  const reachable = (sends) => {
    if (gate.dead) return false
    if (gate.allow > 0) return true
    return !(gate.cut || (sends && gate.sendsOff))
  }
  return {
    async create(body) {
      if (!reachable(false)) throw offlineError()
      return answer("create", opened(await server().create(json(body))))
    },
    async open(body) {
      if (!reachable(false)) throw offlineError()
      return answer("open", opened(await server().open(json(body))))
    },
    async edit(body) {
      if (!reachable(true)) throw offlineError()
      if (gate.allow > 0) gate.allow -= 1
      world.sent.push(body.edit.once)
      const landed = await server().edit(json(body))
      if (gate.loseAnswer) {
        gate.loseAnswer = false
        gate.dead = true
        throw offlineError()
      }
      return answer("edit", landed)
    },
    async since(body, signal) {
      if (!reachable(false)) throw offlineError()
      return answer("since", await server().since(json(body), signal))
    },
    async run(body) {
      if (!reachable(false)) throw offlineError()
      return answer("run", await server().run(json(body)))
    },
  }
}

export function measured(world, remote) {
  return {
    ...remote,
    async edit(body) {
      const request = Buffer.byteLength(JSON.stringify(body))
      const started = performance.now()
      const landed = await remote.edit(body)
      const edits = [body.edit, ...(body.next ?? []).map((each) => each.edit)]
      const ms = (performance.now() - started) / edits.length
      for (const edit of edits)
        world.landings.push({
          once: edit.once,
          writes: edit.writes.length,
          rows: new Set(edit.writes.map((write) => write.node)).size,
          bytes: Buffer.byteLength(JSON.stringify({ deck: body.deck, edit })),
          request,
          ms,
          ok: landed.ok,
        })
      return landed
    },
  }
}

async function openTab(world, name, code, how) {
  const gate = { code, cut: false, sendsOff: false, allow: 0, dead: false, loseAnswer: false }
  const page = (world.pages[name] = (world.pages[name] ?? 0) + 1)
  let next = 0
  const storage = name === "a" ? code.storage.deviceStorage(deckName) : code.storage.memoryStorage()
  if (name === "a") code.device.newPage()
  const opened = await code.open[how === "create" ? "createDoomDeck" : "openDoomDeck"](bridge(world, gate), deckName, {
    once: () => `${name}${String(page)}-${String((next += 1)).padStart(4, "0")}`,
    client: name,
    storage,
    pause: () => Promise.resolve(),
    refit: code.taste.refitBlocks,
    ...(code.taste.redrawBlocks === undefined ? {} : { redraw: code.taste.redrawBlocks }),
  })
  if (!opened.ok) throw new Error(`tab ${name} could not open on ${code.label}: ${JSON.stringify(opened)}`)
  return { name, code, gate, deck: opened.deck }
}

export function withLayers(S, layers) {
  const start = S.deck.start
  if (layers === undefined) return { start, extra: undefined }
  const fold = S.doom.applyEdit(S.doom.emptyDoom, { ...json(start), rev: S.doom.rev(1) })
  const room = layers - S.doom.countsOf(fold).elements
  const bound = start.writes.filter(
    (write) => write.node === S.deck.frame && write.prop !== "parent" && write.prop !== "type",
  )
  const extra = []
  const writes = []
  let at = null
  for (let index = 0; index < room; index += 1) {
    const node = S.doom.nodeId(`s:${String(index + 1)}`)
    at = S.doom.orderKeyBetween(at, null)
    extra.push(node)
    writes.push(
      { node, prop: "type", value: "frame" },
      { node, prop: "parent", value: { id: S.deck.slide, at } },
      {
        node,
        prop: "box",
        value: {
          x: index % 1900,
          y: Math.floor(index / 1900) * 10,
          w: 20,
          h: 20,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
      },
      ...bound.map((write) => ({ ...write, node })),
    )
  }
  return { start: { ...start, writes: [...start.writes, ...writes] }, extra }
}

export async function startWorld({ server, a, b, layers }) {
  server.fixtures.installIndexedDb()
  const world = { S: server, sent: [], landings: [], pages: {}, agentOnces: 0, runs: [] }
  const made = withLayers(server, layers)
  world.extra = made.extra
  world.server = measured(world, server.remote.memoryDoomRemote(made.start))
  world.tabs = {}
  world.tabs.a = await openTab(world, "a", a, "create")
  world.tabs.b = await openTab(world, "b", b, "open")
  return world
}

export async function reloadTab(world, name, code) {
  world.tabs[name].gate.dead = true
  world.tabs[name] = await openTab(world, name, code, "open")
}

export async function swapServer(world, code) {
  const opened = await world.server.open({ deck: deckName })
  const read = code.doom.readFold(json(world.S.doom.foldToJson(opened.fold)))
  if (read === undefined) throw new Error(`${code.label} cannot read the deck ${world.S.label} stored`)
  world.S = code
  world.server = measured(
    world,
    code.remote.memoryDoomRemote(
      { once: "carried", author: { kind: "person", id: "carried" }, writes: [] },
      () => read,
    ),
  )
  await world.server.create({ deck: deckName })
}

export async function serverFold(world) {
  const opened = await world.server.open({ deck: deckName })
  return opened.fold
}

export async function agentLand(world, run, writesOf) {
  const S = world.S
  const fold = await serverFold(world)
  const writes = writesOf(fold, S)
  if (writes === undefined) return { ok: false, why: "nothing to write" }
  const landing = S.doom.land(fold, writes, {
    author: { kind: "agent", id: "aira", run },
    once: `agent-${String((world.agentOnces += 1))}`,
    measure: S.doom.measureWith({}),
    starts: S.taste.startRules,
    variables: S.taste.variablesOf,
    phase: "start",
  })
  if (S.doom.isRefusal(landing)) return { ok: false, why: landing.refused }
  world.runs.push(run)
  const landed = await world.server.edit({ deck: deckName, edit: json(landing.edit) })
  return landed.ok ? { ok: true } : { ok: false, why: landed.refusal }
}

export async function agentStop(world, run) {
  const edit = {
    once: `agent-${String((world.agentOnces += 1))}`,
    author: { kind: "agent", id: "aira", run },
    phase: "stop",
    writes: [],
  }
  const landed = await world.server.edit({ deck: deckName, edit })
  return landed.ok ? { ok: true } : { ok: false, why: landed.refusal }
}

export async function agentUndo(world, run, redo = false) {
  const S = world.S
  const server = world.server
  const id = S.catalog.readDeckId(deckName)
  const host = {
    admit: async () => ({ ok: true }),
    open: async () => {
      const opened = await server.open({ deck: deckName })
      return opened.ok ? { ok: true, deck: id.deck, rev: opened.fold.rev, fold: opened.fold } : opened
    },
    edit: async (_deck, edit) => {
      const landed = await server.edit({ deck: deckName, edit })
      return landed.ok ? { ok: true, deck: id.deck, rev: landed.rev } : landed
    },
    run: async (_deck, name) => server.run({ deck: deckName, run: name }),
    measure: S.doom.measureWith({}),
  }
  host.withUndo = async (_deck, undo) =>
    undo({
      ...host,
      undoRevs: async () => {
        const log = await server.since({ deck: deckName, rev: 0 })
        return new Set(
          (log.ok ? log.edits : []).flatMap((edit) =>
            edit.author.kind === "agent" && edit.runUndo?.undone === true ? [edit.rev] : [],
          ),
        )
      },
    })
  const undone = await S.agent.callTool(
    "airdesign_undo_run",
    { deck: deckName, runId: run, ...(redo ? { redo: true } : {}) },
    { agent: "aira", mint: () => "undo-mint", once: `agent-undo-${String((world.agentOnces += 1))}` },
    host,
  )
  return { ok: undone.fields.ok === true, why: undone.fields.ok === true ? undefined : JSON.stringify(undone.fields) }
}

export async function settle(world) {
  for (let round = 0; round < 4; round += 1)
    for (const tab of Object.values(world.tabs)) {
      tab.gate.cut = false
      tab.gate.sendsOff = false
      await tab.deck.sync().catch(() => undefined)
      await tab.deck.catchUp().catch(() => undefined)
    }
}

const onPage = (nodes) => {
  const seen = new Map()
  const reached = (id) => {
    if (seen.has(id)) return seen.get(id)
    seen.set(id, false)
    const parent = nodes[id]?.parent
    const kept = nodes[id] !== undefined && parent !== null && (parent === undefined || reached(parent.id))
    seen.set(id, kept)
    return kept
  }
  return reached
}

export const visible = (raw) => {
  const shown = {}
  for (const [key, value] of Object.entries(raw)) {
    if (key === "onces" || key === "revs" || key === "rev") continue
    if (key !== "nodes" || value === null || typeof value !== "object") {
      shown[key] = value
      continue
    }
    shown.nodes = {}
    const reached = onPage(value)
    for (const [id, node] of Object.entries(value).toSorted(([one], [two]) => one.localeCompare(two))) {
      if (!reached(id)) continue
      const { rev: _rev, ...rest } = node
      shown.nodes[id] = rest
    }
  }
  return shown
}

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

const said = (value) => String(JSON.stringify(value)).slice(0, 160)

export const differences = (mine, theirs, at = "", depth = 0) => {
  if (JSON.stringify(mine) === JSON.stringify(theirs)) return []
  if (depth > 2 || !isRecord(mine) || !isRecord(theirs)) return [`${at}: tab ${said(mine)}, server ${said(theirs)}`]
  return [...new Set([...Object.keys(mine), ...Object.keys(theirs)])]
    .flatMap((key) => differences(mine[key], theirs[key], at === "" ? key : `${at}.${key}`, depth + 1))
    .slice(0, 3)
}

export async function outcome(world) {
  const fold = await serverFold(world)
  const stored = world.S.doom.foldToJson(fold)
  const log = await world.server.since({ deck: deckName, rev: 0 })
  const onces = (log.ok ? log.edits : []).map((edit) => edit.once)
  const tabs = {}
  for (const [name, tab] of Object.entries(world.tabs)) {
    const doom = tab.code.doom
    const server = doom.readFold(json(stored))
    const mine = visible(doom.foldToJson(tab.deck.view()))
    const theirs = server === undefined ? undefined : visible(doom.foldToJson(server))
    const differ = theirs === undefined ? [] : differences(mine, theirs)
    tabs[name] = {
      equal: theirs !== undefined && differ.length === 0,
      differ,
      readable: server !== undefined,
      pending: tab.deck.pending().length,
      status: tab.deck.status().kind,
      lost: tab.deck.lost(),
      notices: tab.deck.notices().map((notice) => notice.refused ?? notice.kind ?? "notice"),
    }
  }
  return {
    fold,
    nodes: JSON.stringify(visible(stored)),
    twice: onces.filter((once, at) => onces.indexOf(once) !== at),
    tabs,
    sent: world.sent.length,
    landings: world.landings,
  }
}
