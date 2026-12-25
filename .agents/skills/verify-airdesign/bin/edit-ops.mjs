import { agentLand, agentStop, agentUndo, reloadTab, serverFold } from "./edit-world.mjs"

const named = (code, name) => code.deck[name]

const intent = (tab, made) => {
  const { doom, taste } = tab.code
  const view = tab.deck.view()
  const writes = doom.intentWrites(view, [made(view)], {
    mint: tab.deck.mint,
    placement: taste.placementRules,
    starts: taste.startRules,
  })
  if ("refused" in writes) return { ok: false, why: writes.refused }
  return tab.deck.push(writes.writes)
}

const boxOf = (tab, node) => tab.code.doom.propOf(tab.deck.view().nodes.get(node), "box")

const blockRoot = (code, view) => code.blocks.blockRoots(view).at(-1)

const boxedInside = (tab, view, root) =>
  tab.code.doom
    .descendantsOf(view, root)
    .filter((each) => each.type === "shape" && tab.code.doom.propOf(each, "box") !== undefined)

const pushed = (result) => (result.ok ? { ok: true } : { ok: false, why: JSON.stringify(result.refused ?? result) })

const each = (world, one) => (world.extra === undefined ? [one] : world.extra)

const moved = (tab, nodes, by) =>
  nodes.flatMap((node) => {
    const box = boxOf(tab, node)
    return box === undefined ? [] : [{ node, prop: "box", value: { ...box, x: box.x + by } }]
  })

const person = {
  type: (tab, world) =>
    pushed(
      tab.deck.push([
        {
          node: named(tab.code, "title"),
          prop: "text",
          value: tab.code.deck.words(`typed by ${tab.name} ${String(world.step)}`),
        },
      ]),
    ),
  move: (tab, world) => {
    const writes = moved(tab, each(world, named(tab.code, "card")), 10 + world.step)
    return writes.length === 0 ? { ok: false, why: "nothing to move" } : pushed(tab.deck.push(writes))
  },
  delete: (tab, world) =>
    pushed(tab.deck.push(each(world, named(tab.code, "card")).map((node) => ({ node, prop: "parent", value: null })))),
  deleteBlock: (tab) => {
    const root = blockRoot(tab.code, tab.deck.view())
    return root === undefined
      ? { ok: false, why: "no block" }
      : pushed(tab.deck.push([{ node: root, prop: "parent", value: null }]))
  },
  deleteFrame: (tab, world) =>
    pushed(
      tab.deck.push([
        ...[named(tab.code, "frame"), ...(world.extra ?? [])].map((node) => ({ node, prop: "parent", value: null })),
        ...moved(tab, [named(tab.code, "card")], 7),
      ]),
    ),
  frameTitle: (tab) =>
    pushed(
      tab.deck.push([
        { node: named(tab.code, "title"), prop: "parent", value: tab.code.deck.under(named(tab.code, "frame")) },
      ]),
    ),
  liftTitle: (tab, world) => {
    const card = named(tab.code, "card")
    world.lifted = { node: card, box: boxOf(tab, card) }
    return pushed(
      tab.deck.push([
        { node: named(tab.code, "title"), prop: "parent", value: tab.code.deck.under(named(tab.code, "slide")) },
        ...moved(tab, [card], 20),
      ]),
    )
  },
  nestDeep: (tab, world) => {
    const { under } = tab.code.deck
    const held = tab.deck.mint()
    const writes = [
      { node: held, prop: "type", value: "frame" },
      { node: held, prop: "parent", value: under(named(tab.code, "slide")) },
      { node: named(tab.code, "title"), prop: "parent", value: under(held) },
    ]
    let holder = named(tab.code, "slide")
    for (let level = 1; level < tab.code.doom.limits.depth; level += 1) {
      const next = tab.deck.mint()
      writes.push({ node: next, prop: "type", value: "frame" }, { node: next, prop: "parent", value: under(holder) })
      holder = next
    }
    writes.push({ node: named(tab.code, "frame"), prop: "parent", value: under(holder) })
    world.nested = { node: named(tab.code, "title"), parent: held }
    return pushed(tab.deck.push(writes))
  },
  bindRadius: (tab) => {
    const { theme, size, values } = tab.code.doom.deckOf(tab.deck.view())
    const value = tab.code.taste.variablesOf(theme, size, values)["radius.card"]
    const card = named(tab.code, "card")
    return pushed(
      tab.deck.push([
        { node: card, prop: "radius", value },
        { node: card, prop: "bound", value: { radius: "radius.card" } },
      ]),
    )
  },
  setRadius: (tab, world) =>
    pushed(tab.deck.push([{ node: named(tab.code, "card"), prop: "radius", value: 3 + world.step }])),
  turn: (tab, world) => {
    const result = tab.deck.push([
      { node: named(tab.code, "title"), prop: "text", value: tab.code.deck.words(`turned ${String(world.step)}`) },
    ])
    if (result.ok && "once" in result) world.turned = result.once
    return pushed(result)
  },
  drawn: (tab, world) =>
    world.turned === undefined
      ? { ok: false, why: "nothing turned" }
      : pushed(
          tab.deck.push([{ node: named(tab.code, "card"), prop: "name", value: `drawn ${String(world.step)}` }], {
            follows: world.turned,
          }),
        ),
  undo: (tab) => tab.deck.undo(),
  redo: (tab) => tab.deck.redo(),
  undoRun: async (tab, world) => {
    const run = world.runs.at(-1)
    if (run === undefined) return { ok: false, why: "no agent run" }
    return tab.deck.undoRun(run)
  },
  redoRun: async (tab, world) => {
    const run = world.runs.at(-1)
    if (run === undefined) return { ok: false, why: "no agent run" }
    if (tab.deck.redoRun === undefined) return { ok: false, why: "no redo of a run in this code" }
    return tab.deck.redoRun(run)
  },
  style: (tab, _world, choice = 0) => pushed(intent(tab, (view) => tab.code.blocks.restyle(view, choice))),
  paste: (tab) =>
    pushed(
      intent(tab, (view) => ({
        op: "paste",
        piece: tab.code.blocks.placedPiece(view, 0),
        parent: named(tab.code, "slide"),
      })),
    ),
  redraw: (tab, world, choice = 1 + world.step) => {
    const view = tab.deck.view()
    const root = blockRoot(tab.code, view)
    const made = root === undefined ? undefined : tab.code.blocks.rebuilt(view, root, choice)
    return made === undefined ? { ok: false, why: "no block" } : pushed(intent(tab, () => made))
  },
  resizeBlock: (tab) => {
    const view = tab.deck.view()
    const root = blockRoot(tab.code, view)
    const box = root === undefined ? undefined : boxOf(tab, root)
    if (box === undefined) return { ok: false, why: "no block" }
    return pushed(tab.deck.push([{ node: root, prop: "box", value: { ...box, w: box.w + 160, h: box.h + 90 } }]))
  },
  growPastBody: (tab) => {
    const view = tab.deck.view()
    const root = blockRoot(tab.code, view)
    const box = root === undefined ? undefined : boxOf(tab, root)
    if (box === undefined) return { ok: false, why: "no block" }
    return pushed(tab.deck.push([{ node: root, prop: "box", value: { ...box, h: 760 } }]))
  },
  recolour: (tab, world) => {
    const view = tab.deck.view()
    const root = blockRoot(tab.code, view)
    const kid =
      root === undefined ? undefined : tab.code.doom.descendantsOf(view, root).find((each) => each.type === "shape")
    if (kid === undefined) return { ok: false, why: "no block" }
    const fills = tab.code.blocks.recolour(world.step)
    world.recoloured = { node: kid.id, fills }
    return pushed(tab.deck.push([{ node: kid.id, prop: "fills", value: fills }]))
  },
  fade: (tab, world) => {
    const view = tab.deck.view()
    const root = blockRoot(tab.code, view)
    const kid =
      root === undefined ? undefined : tab.code.doom.descendantsOf(view, root).find((each) => each.type === "shape")
    if (kid === undefined) return { ok: false, why: "no block" }
    world.faded = { node: kid.id, opacity: 0.4 }
    return pushed(tab.deck.push([{ node: kid.id, prop: "opacity", value: 0.4 }]))
  },
  unfade: (tab, world) =>
    world.faded === undefined
      ? { ok: false, why: "nothing faded" }
      : pushed(tab.deck.push([{ node: world.faded.node, prop: "parent", value: null }])),
  detachBlock: (tab) => {
    const root = blockRoot(tab.code, tab.deck.view())
    return root === undefined
      ? { ok: false, why: "no block" }
      : pushed(tab.deck.push([{ node: root, prop: "origin", value: null }]))
  },
  dim: (tab) => {
    const root = blockRoot(tab.code, tab.deck.view())
    return root === undefined
      ? { ok: false, why: "no block" }
      : pushed(tab.deck.push([{ node: root, prop: "opacity", value: 0.5 }]))
  },
  detachChild: (tab) => {
    const view = tab.deck.view()
    const root = blockRoot(tab.code, view)
    const kid = root === undefined ? undefined : tab.code.doom.childrenOf(view, root)[0]
    return kid === undefined
      ? { ok: false, why: "no block" }
      : pushed(tab.deck.push([{ node: kid.id, prop: "parent", value: null }]))
  },
  moveChild: (tab, world) => {
    const view = tab.deck.view()
    const root = blockRoot(tab.code, view)
    const kid = root === undefined ? undefined : boxedInside(tab, view, root)[0]
    if (kid === undefined) return { ok: false, why: "no block" }
    world.unlinked = root
    return pushed(tab.deck.push(moved(tab, [kid.id], 40)))
  },
  resizeChild: (tab, world) => {
    const view = tab.deck.view()
    const root = world.unlinked ?? blockRoot(tab.code, view)
    const kid = root === undefined ? undefined : boxedInside(tab, view, root).at(-1)
    const box = kid === undefined ? undefined : boxOf(tab, kid.id)
    if (kid === undefined || box === undefined) return { ok: false, why: "no block" }
    world.reshaped = { node: kid.id, box: { ...box, w: box.w + 120 } }
    return pushed(tab.deck.push([{ node: kid.id, prop: "box", value: world.reshaped.box }]))
  },
  offline: (tab) => {
    tab.gate.cut = true
    return { ok: true }
  },
  sendsOff: (tab) => {
    tab.gate.sendsOff = true
    return { ok: true }
  },
  online: async (tab) => {
    tab.gate.cut = false
    tab.gate.sendsOff = false
    await tab.deck.sync().catch(() => undefined)
    return { ok: true }
  },
  sync: async (tab) => {
    await tab.deck.sync().catch(() => undefined)
    return { ok: true }
  },
  catchUp: async (tab) => {
    const was = tab.gate.cut
    tab.gate.cut = false
    await tab.deck.catchUp().catch(() => undefined)
    tab.gate.cut = was
    return { ok: true }
  },
  sendOne: async (tab) => {
    tab.gate.allow = 1
    await tab.deck.sync().catch(() => undefined)
    tab.gate.allow = 0
    return { ok: true }
  },
  loseAnswer: async (tab) => {
    tab.gate.allow = 1
    tab.gate.loseAnswer = true
    await tab.deck.sync().catch(() => undefined)
    tab.gate.allow = 0
    tab.gate.dead = false
    return { ok: true }
  },
  reload: async (tab, world) => {
    await tab.deck.saved().catch(() => undefined)
    await reloadTab(world, tab.name, world.after[tab.name])
    return { ok: true }
  },
  reloadMidSend: async (tab, world) => {
    await tab.deck.saved().catch(() => undefined)
    tab.gate.loseAnswer = true
    await tab.deck.sync().catch(() => undefined)
    await reloadTab(world, tab.name, world.after[tab.name])
    return { ok: true }
  },
}

const agent = {
  resize: (world) =>
    agentLand(world, `run-${String(world.step)}`, (fold, S) => {
      const root = blockRoot(S, fold)
      const node = root === undefined ? undefined : fold.nodes.get(root)
      const box = S.doom.propOf(node, "box")
      if (box === undefined) return undefined
      const { "box.w": _width, ...bound } = S.doom.propOf(node, "bound") ?? {}
      return [
        { node: root, prop: "box", value: { ...box, w: box.w - 160 } },
        { node: root, prop: "bound", value: Object.keys(bound).length === 0 ? null : bound },
      ]
    }),
  nudge: (world) =>
    agentLand(world, `run-${String(world.step)}`, (_fold, S) => [
      { node: S.deck.title, prop: "name", value: `Nudged at ${String(world.step)}` },
    ]),
  rename: (world) =>
    agentLand(world, `run-${String(world.step)}`, (_fold, S) =>
      each(world, S.deck.card).map((node) => ({ node, prop: "name", value: "Named by the agent" })),
    ),
  opacity: (world) =>
    agentLand(world, `run-${String(world.step)}`, (fold, S) => {
      const root = blockRoot(S, fold)
      return root === undefined
        ? undefined
        : [root, ...(world.extra ?? [])].map((node) => ({ node, prop: "opacity", value: 0.5 }))
    }),
  fade: async (world) => {
    const done = await agentLand(world, `run-${String(world.step)}`, (fold, S) => {
      const root = blockRoot(S, fold)
      const kid =
        root === undefined ? undefined : S.doom.descendantsOf(fold, root).find((each) => each.type === "shape")
      if (kid === undefined) return undefined
      world.faded = { node: kid.id, opacity: 0.25 }
      return [
        { node: kid.id, prop: "opacity", value: 0.25 },
        { node: kid.id, prop: "hand.opacity", value: true },
      ]
    })
    if (done.ok === false && world.faded !== undefined) world.faded = { ...world.faded, refused: done.why }
    return done
  },
  redraw: (world) =>
    agentLand(world, `run-${String(world.step)}`, (fold, S) => {
      const root = blockRoot(S, fold)
      const made = root === undefined ? undefined : S.blocks.rebuilt(fold, root, 2)
      if (made === undefined) return undefined
      let minted = 0
      return S.blocks.intentWrites(fold, made, () =>
        S.doom.nodeId(`agent${String(world.step)}:${String((minted += 1))}`),
      )
    }),
  release: async (world) => {
    const done = await agentLand(world, `run-${String(world.step)}`, (fold, S) => {
      const root = blockRoot(S, fold)
      const node = world.recoloured?.node
      const made = root === undefined || node === undefined ? undefined : S.blocks.released?.(fold, root, node)
      if (made === undefined) return undefined
      let minted = 0
      return S.blocks.intentWrites(fold, made, () =>
        S.doom.nodeId(`agent${String(world.step)}:${String((minted += 1))}`),
      )
    })
    if (done?.ok !== false) world.released = true
    return done
  },
  values: (world) =>
    agentLand(world, `run-${String(world.step)}`, (_fold, S) => [
      { node: S.deck.deckNode, prop: "values.radius.card", value: 13 + world.step },
    ]),
  undo: (world) => {
    const run = world.runs.at(-1)
    return run === undefined ? { ok: false, why: "no agent run" } : agentUndo(world, run)
  },
  redo: (world) => {
    const run = world.runs.at(-1)
    return run === undefined ? { ok: false, why: "no agent run" } : agentUndo(world, run, true)
  },
  stop: (world) => {
    const run = world.runs.at(-1)
    return run === undefined ? { ok: false, why: "no agent run" } : agentStop(world, run)
  },
}

export const opNames = { person: Object.keys(person), agent: Object.keys(agent) }

export const reloads = new Set(["reload", "reloadMidSend"])

const network = new Set(["offline", "sendsOff", "online", "sync", "catchUp", "sendOne", "reload", "reloadMidSend"])

async function live(tab, world, op, arg) {
  if (!tab.gate.cut) await tab.deck.catchUp().catch(() => undefined)
  const done = await person[op](tab, world, arg)
  if (!tab.gate.cut && !tab.gate.sendsOff) await tab.deck.sync().catch(() => undefined)
  return done
}

export async function act(world, [who, op, arg]) {
  if (who === "agent") {
    if (!(op in agent)) throw new Error(`no agent op ${op}; the agent does ${opNames.agent.join(", ")}`)
    return agent[op](world)
  }
  const tab = world.tabs[who]
  if (tab === undefined) throw new Error(`no tab ${who}; the tabs are a and b`)
  if (!(op in person)) throw new Error(`no op ${op}; a tab does ${opNames.person.join(", ")}`)
  return network.has(op) ? person[op](tab, world, arg) : live(tab, world, op, arg)
}

export { serverFold }
