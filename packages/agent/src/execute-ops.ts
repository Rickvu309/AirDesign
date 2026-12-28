import type { ExportFormat } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { CallBudgetError, placementRules, refitBlocks, restyleSteps, startRules, variablesOf } from "@airdesign/taste"

import { doomRefused, refused, sizeFull, type Answer } from "./answer.js"
import { detachedNote, noteDetached } from "./detached-note.js"
import { knowPictures } from "./balance-logos.js"
import { planImages } from "./plan-images.js"
import { grownResize, resizedBelowMinimum, resizedPastFit } from "./box-minimum.js"
import { imagesPerCall, laidAheadChars, shotsPerCall } from "./budget.js"
import { budgeted, CallRefused, charged, handBackIfDrawn, owedRest, unlessRefused } from "./call-budget.js"
import type { DeckHost, Opened, Shot, Traced } from "./deck-host.js"
import { operationIn } from "./film-ops.js"
import { askedField } from "./film-shot-fields.js"
import { withCatalogFonts } from "./font-names.js"
import { withKnownIcons } from "./icon-names.js"
import { measuredSteps } from "./land-edit.js"
import { charsAhead, copiesPastRoom, laidAhead } from "./lay-ahead.js"
import { leavingMeasure } from "./leaving-measure.js"
import { laidOnce } from "./read-nodes.js"
import { imageNames, imageProblem, type NamedImage, type NamedImages, pictureSizes, withAsset } from "./named-image.js"
import { handBack } from "./hand-back.js"
import { onceIds } from "./once-ids.js"
import { type Redrawn, redrawnBy } from "./redraw-truth.js"
import { stepped, type OperationContext } from "./operation.js"
import { presentOnlyRefusal } from "./page-refusals.js"
import { printsAway, printsOf } from "./studio-prints.js"
import { deckOperationOf, unknownNote, verbFields, type Verb } from "./verb-fields.js"

export type Plan = {
  readonly opened: Opened
  readonly host: DeckHost
  readonly pendingFonts: ReadonlySet<string>
  readonly once: string
  readonly run: string
  readonly session: doom.IntentSession
  readonly pictures: Map<string, doom.Natural>
  readonly found: Map<string, NamedImage>
  images: number
  traced: number
  looks: number
  source?: { key: string; pixels: Traced }
  view: doom.Doom
  ops: number
  read: boolean
  shared?: boolean
  account?: boolean
  readonly intents: doom.Intent[]
  readonly intentOps: { readonly op: number; readonly verb: Verb }[]
  readonly detached: Map<doom.NodeId, number>
  readonly changedWrites: Set<doom.Write>
  readonly redraws: Redrawn[]
  readonly names: Map<string, string>
  readonly shots: Shot[]
  readonly seen: string[]
  wholeDeck: boolean
  shotWidth?: number
  shotLimit?: number
  limited: boolean
  readonly exports: { readonly format: ExportFormat; readonly slides: readonly doom.NodeId[] | undefined }[]
  retired?: string
  readonly swapped: string[]
  readonly noted: ((view: doom.Doom) => readonly string[])[]
  readonly cut: Map<string, readonly string[]>
  refused?: { readonly op: number; readonly said: string; readonly answer: Readonly<Record<string, unknown>> }
  readonly ahead: Ahead
  readonly prints: ReturnType<typeof printsOf>
}

type Look = Parameters<NonNullable<doom.PlacementRules["restyle"]>>[1]
type Rebuild = Extract<doom.Intent, { op: "rebuild" }>
type Ahead = { drawn?: { readonly fold: doom.Doom; readonly look: Look; readonly rebuilds: readonly Rebuild[] } }

class RestyleAhead extends Error {
  readonly fold: doom.Doom
  readonly look: Look
  constructor(fold: doom.Doom, look: Look) {
    super("restyle the deck's blocks before the edit")
    this.fold = fold
    this.look = look
  }
}

const restyledFrom =
  (ahead: Ahead): NonNullable<doom.PlacementRules["restyle"]> =>
  (fold, look) => {
    const { drawn } = ahead
    if (drawn !== undefined && drawn.fold === fold && doom.sameValue(drawn.look, look)) return drawn.rebuilds
    throw new RestyleAhead(fold, look)
  }

const refitWithin: doom.Refit = (before, writes, after) => {
  const refitted = refitBlocks(before, writes, after)
  unlessRefused()
  return refitted
}

function grownAhead(theme: doom.Theme, { base, next }: Rebuild): void {
  for (const piece of [base, next])
    try {
      doom.grownTree(theme, piece)
    } catch {
      return
    }
}

async function restyleAhead(ahead: Ahead, { fold, look }: RestyleAhead): Promise<void> {
  const rebuilds: Rebuild[] = []
  const { theme } = doom.deckOf(fold)
  for (const rebuild of restyleSteps(fold, look)) {
    await handBackIfDrawn()
    await handBack()
    if (rebuild === undefined) continue
    rebuilds.push(rebuild)
    charged(() => grownAhead(theme, rebuild))
    await handBackIfDrawn()
    await handBack()
  }
  unlessRefused()
  ahead.drawn = { fold, look, rebuilds }
}

export type OpAnswer = { readonly said: string; readonly fields: Readonly<Record<string, unknown>> }

export class OpRefused extends Error {
  readonly said: string
  readonly answer: Readonly<Record<string, unknown>>
  constructor({ said, fields }: OpAnswer) {
    super(String(fields.note))
    this.said = said
    this.answer = fields
  }
}

export function newPlan(
  opened: Opened,
  host: DeckHost,
  once: string,
  agent: { readonly id: string; readonly name?: string | undefined },
  runId: string | undefined,
  pendingFonts: ReadonlySet<string>,
): Plan {
  const ids = onceIds(once)
  const run = runId ?? ids.run
  const pictures = new Map<string, doom.Natural>()
  const ahead: Ahead = {}
  const session = doom.intentSession(opened.fold, {
    author: {
      kind: "agent",
      id: agent.id,
      run,
      ...(runId === undefined && agent.name !== undefined ? { name: agent.name } : {}),
    },
    once,
    mint: ids.mint,
    placement: { ...placementRules, restyle: restyledFrom(ahead) },
    starts: startRules,
    refit: refitWithin,
    pictures,
    ...(runId === undefined ? { phase: "start" as const } : {}),
  })
  return {
    opened,
    host,
    pendingFonts,
    once,
    run,
    session,
    pictures,
    found: new Map(),
    images: 0,
    traced: 0,
    looks: 0,
    view: opened.fold,
    ops: 0,
    read: false,
    intents: [],
    intentOps: [],
    swapped: [],
    noted: [],
    cut: new Map(),
    detached: new Map(),
    changedWrites: new Set(),
    redraws: [],
    names: new Map(),
    shots: [],
    seen: [],
    limited: false,
    exports: [],
    wholeDeck: false,
    ahead,
    prints: printsOf(host.account),
  }
}

const tracesPerCall = { deck: 4, film: 16 } as const

function modelsOf({ host: { models }, opened: { deck } }: Plan): Pick<OperationContext, "models"> {
  if (models === undefined) return {}
  return { models: { keep: (bytes) => models.keep(deck, bytes), read: (sha256s) => models.read(deck, sha256s) } }
}

function photoOf({ host: { photo }, opened: { deck } }: Plan): Pick<OperationContext, "photo"> {
  if (photo === undefined) return {}
  return {
    photo: {
      recipes: (assets) => photo.recipes(deck, assets),
      bake: (asset, recipe) => photo.bake(deck, asset, recipe),
      shadow: (asset, shade) => photo.shadow(deck, asset, shade),
      place: (asset, ask) => photo.place(deck, asset, ask),
      split: (asset, ask) => photo.split(deck, asset, ask),
      recording: (ask) => photo.recording(deck, ask),
    },
  }
}

type Nodes = { readonly view: { readonly nodes: ReadonlyMap<doom.NodeId, doom.Node> } }

export function opRefusal(
  plan: Nodes,
  op: number,
  verb: Verb,
  answer: Readonly<Record<string, unknown>>,
  asked?: unknown,
): OpAnswer {
  const { note, form, ...rest } = answer
  const listed = unknownNote(plan.view.nodes, verb, answer, asked)
  const said = listed ?? String(note)
  return {
    said,
    fields: {
      ...rest,
      ...(listed !== undefined || form === undefined ? {} : { form }),
      op,
      verb,
      note: `Operation ${String(op)} (${verb}): ${said}`,
    },
  }
}

function stop(plan: Nodes, op: number, verb: Verb, result: Answer, asked?: unknown): never {
  throw new OpRefused(opRefusal(plan, op, verb, result.fields, asked))
}

function stopDoom(
  plan: Plan,
  op: number,
  verb: Verb,
  refusal: doom.IntentRefusal | doom.Refusal,
  asked?: unknown,
): never {
  const { at: _at, change: _change, ...rest } = refusal as doom.IntentRefusal
  return stop(plan, op, verb, doomRefused(rest), asked)
}

async function fetched(plan: Plan, op: number, verb: Verb, names: readonly string[], field: string) {
  const got = await planImages(plan, names)
  if (got === undefined)
    stop(
      plan,
      op,
      verb,
      refused("limit", {
        field,
        note: `One call fetches at most ${String(imagesPerCall)} images. Add the rest in another call.`,
      }),
    )
  return got
}

async function withImages(plan: Plan, op: number, verb: Verb, intent: doom.Intent) {
  const names = plan.host.images === undefined ? [] : imageNames(intent)
  const found: NamedImages | undefined = names.length === 0 ? undefined : await fetched(plan, op, verb, names, "fill")
  const problem = imageProblem(intent, found)
  if (problem !== undefined) stop(plan, op, verb, problem)
  if (found === undefined) return intent
  for (const [asset, size] of pictureSizes(found)) plan.pictures.set(asset, size)
  return withAsset(intent, found)
}

function inFilmWords(refusal: doom.IntentRefusal): doom.IntentRefusal {
  const { node: _node, prop: _prop, ...rest } = refusal
  const field = askedField(refusal)
  return { ...rest, ...(field === undefined ? {} : { field }) }
}

async function step(plan: Plan, op: number, verb: Verb, intent: doom.Intent, asked?: unknown) {
  if (plan.intents.length >= doom.limits.batch)
    stop(
      plan,
      op,
      verb,
      refused("limit", {
        note: `One call makes at most ${String(doom.limits.batch)} changes, and this one reached that before this operation. Send the rest in a second call.`,
      }),
    )
  const presentOnly = presentOnlyRefusal(plan.view, intent)
  if (presentOnly !== undefined) stop(plan, op, verb, presentOnly)
  unlessRefused()
  await handBackIfDrawn()
  if (copiesPastRoom(plan.view, intent)) stop(plan, op, verb, refused("limit", { note: sizeFull }))
  const ahead = charsAhead(plan.view, intent)
  if (ahead > laidAheadChars)
    stop(
      plan,
      op,
      verb,
      refused("limit", {
        note: `This ${verb} would lay out ${ahead.toLocaleString("en-US")} characters of text, more than the ${laidAheadChars.toLocaleString("en-US")} one call lays out, so nothing landed. Name fewer targets or fewer layers that lines join to them, and send the rest in another call.`,
      }),
    )
  const measure = await laidAhead(plan.view, intent, await leavingMeasure(plan.host, [plan.view], [intent]))
  const stepOnce = () => measuredSteps(plan.session.step(intent, true, measure), plan.host, plan.pendingFonts)
  const stepped = await printsAway(
    () =>
      stepOnce().catch(async (error: unknown) => {
        if (!(error instanceof RestyleAhead)) throw error
        await restyleAhead(plan.ahead, error)
        return stepOnce()
      }),
    plan.prints,
  )
  if ("fields" in stepped) stop(plan, op, verb, stepped)
  if ("refused" in stepped) stopDoom(plan, op, verb, intent.op === "film" ? inFilmWords(stepped) : stepped, asked)
  plan.intents.push(intent)
  plan.intentOps.push({ op, verb })
  for (const write of stepped.changedWrites) plan.changedWrites.add(write)
  noteDetached(plan.detached, stepped.changedWrites, op)
  const redrawn = redrawnBy(plan.host, plan.once, plan.view, stepped.view, intent, stepped.changedWrites)
  if (redrawn !== undefined) plan.redraws.push(redrawn)
  plan.view = stepped.view
  return stepped.added
}

async function allOrNothing<T>(plan: Plan, work: () => Promise<T>): Promise<T> {
  const undo = plan.session.mark()
  const { view, intents, redraws } = plan
  const [steps, told] = [intents.length, redraws.length]
  const [changed, detached] = [new Set(plan.changedWrites), new Map(plan.detached)]
  try {
    return await work()
  } catch (error) {
    undo()
    plan.view = view
    intents.length = plan.intentOps.length = steps
    redraws.length = told
    plan.changedWrites.clear()
    for (const write of changed) plan.changedWrites.add(write)
    plan.detached.clear()
    for (const [node, op] of detached) plan.detached.set(node, op)
    throw error
  }
}

async function compile(
  plan: Plan,
  op: number,
  verb: Verb,
  raw: Readonly<Record<string, unknown>>,
  intent: string = verb,
) {
  const { theme, size, values } = doom.deckOf(plan.view)
  const asked = doom.readIntent({ ...raw, op: intent }, variablesOf(theme, size, values))
  if ("refused" in asked) stopDoom(plan, op, verb, asked, raw.kind)
  const grown = await printsAway(() => grownResize(plan.view, asked), plan.prints)
  const read = grown?.intent ?? asked
  const short = await printsAway(
    () => resizedBelowMinimum(plan.view, read) ?? resizedPastFit(plan.view, read),
    plan.prints,
  )
  if (short !== undefined) stop(plan, op, verb, short)
  const named = withKnownIcons(withCatalogFonts(read))
  if ("fields" in named) stop(plan, op, verb, named)
  const added = await step(plan, op, verb, await withImages(plan, op, verb, named), raw.kind)
  if (grown !== undefined && !plan.swapped.includes(grown.note)) plan.swapped.push(grown.note)
  return added
}

const fieldsOf = (raw: unknown): Readonly<Record<string, unknown>> =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : raw === undefined
      ? {}
      : { target: raw }

function known(plan: Nodes, op: number, verb: Verb, fields: Readonly<Record<string, unknown>>) {
  const allowed = new Set(verbFields[verb])
  const unknown = Object.keys(fields).find((key) => !allowed.has(key))
  if (unknown !== undefined) stop(plan, op, verb, refused("field", { field: unknown, fault: "unknown" }))
}

const noDeck: Nodes = { view: { nodes: new Map() } }

export async function runDeckless(op: number, verb: Verb, raw: unknown): Promise<unknown> {
  const operation = deckOperationOf(verb)
  if (operation?.readsNoDeck !== true) throw new Error(`${verb} reads a deck, so it cannot run without one`)
  const fields = fieldsOf(raw)
  known(noDeck, op, verb, fields)
  return operation.run({ product: doom.products[0], refuse: (answer) => stop(noDeck, op, verb, answer) }, fields)
}

function nodeOf(plan: Plan, op: number, verb: Verb, id: unknown, field: string): doom.Node {
  const role = field === "target" ? doom.resolveRoleTarget(plan.view, id) : undefined
  if (role !== undefined && "missingRole" in role)
    stop(
      plan,
      op,
      verb,
      refused("field", {
        field,
        node: role.slide,
        note: `Slide ${role.slide} has no ${role.missingRole} layer. Use get({ target: "${role.slide}" }) to list its layers.`,
      }),
    )
  if (doom.isRefusal(role)) stopDoom(plan, op, verb, role)
  const key = doom.readNodeId(id)
  const node = role ?? (key === undefined ? undefined : plan.view.nodes.get(key))
  if (node === undefined || !doom.onDeck(plan.view.nodes, node.id) || node.type === "deck")
    stop(
      plan,
      op,
      verb,
      id === undefined
        ? refused("field", { field, fault: "missing" })
        : refused("dead", { field, node: typeof id === "string" ? id : JSON.stringify(id) }),
    )
  return node
}

function viewed(plan: Plan): Opened {
  return { ok: true, deck: plan.opened.deck, rev: plan.opened.rev, fold: plan.view }
}

export function contextOf(plan: Plan, op: number, verb: Verb): OperationContext {
  return {
    account: plan.host.account,
    get view() {
      return plan.view
    },
    began: plan.opened.fold,
    get opened() {
      return viewed(plan)
    },
    get product() {
      return doom.deckProduct(plan.view)
    },
    node: (id, field) => nodeOf(plan, op, verb, id, field),
    edit: ({ op: intent, ...raw }) => compile(plan, op, intent as Verb, raw, intent),
    step: async (intent) => {
      if (!(stepped as readonly string[]).includes(intent.op))
        throw new Error(
          `${verb} sent a ${intent.op} intent to step, which takes only ${stepped.slice(0, -1).join(", ")} and ${stepped.at(-1)!}: send it through edit`,
        )
      return step(plan, op, verb, intent)
    },
    allOrNothing: (work) => allOrNothing(plan, work),
    refuse: (answer) => stop(plan, op, verb, answer),
    detached: (node) => detachedNote(plan.detached, node),
    guarded: (node) => {
      const held = plan.view.runs.get(plan.run)?.guarded
      return (
        held !== undefined &&
        [node, ...doom.descendantsOf(plan.view, node).map(({ id }) => id)].some((id) => held.has(id))
      )
    },
    screenshot: (slide, width, limit, view) => {
      const shot: Shot = view === undefined ? { slide } : { slide, view: { ...view, width } }
      if (!plan.shots.some((each) => doom.sameValue(each, shot))) plan.shots.push(shot)
      if (view === undefined) plan.shotWidth = Math.max(width, plan.shotWidth ?? width)
      if (limit !== undefined) plan.shotLimit = Math.max(limit, plan.shotLimit ?? 0)
    },
    exportDeck: (format, slides) => {
      const ask = { format, slides }
      if (!plan.exports.some((each) => doom.sameValue(each, ask))) plan.exports.push(ask)
    },
    sheet: () => {
      plan.wholeDeck = true
    },
    laid: (slides, view, holds) =>
      laidOnce(view ?? plan, plan.host, plan.opened.deck, view ?? plan.view, slides, holds),
    fetches: plan.host.images !== undefined,
    images: (names, field) => fetched(plan, op, verb, names, field),
    ...modelsOf(plan),
    ...photoOf(plan),
    look: async (pictures, needed = true) => {
      if (plan.looks >= shotsPerCall) return "many"
      plan.looks += 1
      const image = await plan.host.look?.(plan.opened.deck, pictures)
      if (image === undefined && !needed) return "unseen"
      if (image === undefined)
        stop(plan, op, verb, refused("field", { note: "The photo could not be shown. Ask again in a few seconds." }))
      plan.seen.push(image)
      return "seen"
    },
    traceImage: async (asset, size, crop) => {
      if (plan.traced >= tracesPerCall[doom.deckProduct(plan.view) === "motion" ? "film" : "deck"]) return "many"
      plan.traced += 1
      const key = JSON.stringify([asset, size, crop?.x, crop?.y, crop?.w, crop?.h])
      if (plan.source?.key === key) return plan.source.pixels
      const pixels = await plan.host.traceImage?.(plan.opened.deck, asset, size, crop)
      if (typeof pixels === "object") plan.source = { key, pixels }
      return pixels
    },
    pictures: async (nodes) => {
      await knowPictures(plan.host, plan.opened.deck, plan.view, nodes, plan.pictures)
      return plan.pictures
    },
    named: (name, ids) => {
      if (ids.length === 1 && typeof name === "string") plan.names.set(name, ids[0] as string)
    },
    read: () => {
      plan.read = true
    },
    retired: (note) => {
      plan.retired = note
    },
    swapped: (notes) => {
      plan.swapped.push(...notes.filter((note) => !plan.swapped.includes(note)))
    },
    noted: (notes) => {
      plan.noted.push(notes)
    },
    cut: (drawing, notes) => {
      plan.cut.set(drawing, notes)
    },
  }
}

export async function runOperation(plan: Plan, verb: Verb, raw: unknown): Promise<unknown> {
  plan.ops += 1
  const op = plan.ops
  const fields = fieldsOf(raw)
  const held = deckOperationOf(verb)!
  const operation = operationIn(doom.deckProduct(plan.view), verb, held)
  if (typeof operation === "string") return stop(plan, op, verb, refused("field", { note: operation }))
  const open =
    operation.open !== undefined && Object.entries(operation.open).every(([key, value]) => fields[key] === value)
  if (!open) known(plan, op, verb, fields)
  await owedRest()
  const steps = plan.intents.length
  return budgeted(async () => {
    try {
      return await printsAway(
        () => operation.run(contextOf(plan, op, verb), fields),
        plan.prints,
        () => plan.intents.length === steps,
      )
    } catch (error) {
      if (error instanceof CallRefused || error instanceof CallBudgetError)
        stop(plan, op, verb, refused("limit", { note: error.message }))
      throw error
    } finally {
      await handBackIfDrawn()
    }
  })
}
