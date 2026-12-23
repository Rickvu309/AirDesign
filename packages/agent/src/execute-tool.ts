import { readExecute, readNamedDeck, type DeckId } from "@airdesign/catalog"
import { summaryCut } from "./summary-cut.js"
import * as doom from "@airdesign/doom"

import { answered, doomRefused, hostRefused, refused, told, unadmitted, type Answer } from "./answer.js"
import { mostAsked, resultChars, shotsPerCall } from "./budget.js"
import { contactSheets, shotsWithDeck } from "./contact-sheets.js"
import { resultOf } from "./script-result.js"
import { readAnswer } from "./deck-read.js"
import { wordsAhead } from "./agent-read.js"
import type { DeckHost, Opened } from "./deck-host.js"
import { OpRefused, newPlan, opRefusal, runDeckless, runOperation, type Plan } from "./execute-ops.js"
import { exported } from "./execute-exports.js"
import type { AccountContext, AccountOperation, Creation } from "./operation.js"
import { hiddenFrom, operationOf, verbs, type Verb } from "./verb-fields.js"
import { landEdit, landedBefore, type Agent, type Landed } from "./land-edit.js"
import { tellRedraws } from "./redraw-truth.js"
import { leavingMeasure } from "./leaving-measure.js"
import { problemsNote, listed } from "./problems-answer.js"
import { onceIds } from "./once-ids.js"
import { loadModels } from "./stored-models.js"
import { withOtherRuns } from "./other-runs.js"
import { scriptPool, type OpAnswer } from "./script-pool.js"
import { laterFaults } from "./later-faults.js"
import { stopped } from "./script-stop.js"
import { templateImagesMissing, templateMissing } from "./template-ops.js"
import { crossed, fetchedOf, marked, noted, withFetched } from "./person-hold.js"

export const scriptFunctions: readonly string[] = verbs
const scripts = scriptPool(scriptFunctions)
const sharingChanged = "Sharing changed as each call ran."

function opSaid(op: number, verb: string, answer: Answer): { said: string; fields: Readonly<Record<string, unknown>> } {
  const said = String(answer.fields.note)
  return { said, fields: { ...answer.fields, op, verb, note: `Operation ${String(op)} (${verb}): ${said}` } }
}

class Declined extends Error {}

function accountContext(
  host: DeckHost,
  deck: DeckId | undefined,
  refuse: (answer: Answer) => never,
  shared: () => void,
  creation: { current?: Creation } = {},
): AccountContext {
  return {
    host,
    deck,
    refuse,
    shared,
    get created() {
      return creation.current !== undefined
    },
    create: (made) => {
      creation.current = made
    },
  }
}

const labelled = (operation: AccountOperation, op: number, answer: Answer) =>
  operation.labels === false
    ? { said: String(answer.fields.note), fields: answer.fields }
    : opSaid(op, operation.name, answer)

const givesLimit = (fields: unknown) => typeof fields === "object" && fields !== null && Object.hasOwn(fields, "limit")

const resultRoom = (limited: boolean) => (limited ? mostAsked.resultChars : resultChars)

async function answerOp(plan: Plan, verb: string, fields: unknown): Promise<OpAnswer> {
  const operation = operationOf(verb)!
  if (givesLimit(fields)) plan.limited = true
  try {
    if (operation.deck === undefined) return { ok: true, value: await runOperation(plan, verb as Verb, fields) }
    plan.ops += 1
    if (operation.deck === "none") {
      const said = `Omit the deck id when calling ${verb}.`
      throw new OpRefused({ said, fields: refused("field", { note: said }).fields })
    }
    const refuse = (answer: Answer): never => {
      throw new OpRefused(labelled(operation, plan.ops, answer))
    }
    const shared = () => {
      plan.shared = true
    }
    return { ok: true, value: await operation.run(accountContext(plan.host, plan.opened.deck, refuse, shared), fields) }
  } catch (thrown) {
    if (!(thrown instanceof OpRefused)) throw thrown
    plan.refused = { op: plan.ops, said: thrown.said, answer: thrown.answer }
    return { ok: false, message: thrown.message }
  }
}

function nothingLanded(fields: Readonly<Record<string, unknown>>): Answer {
  return told(false, { ...fields, note: `Nothing landed. ${String(fields.note)}` })
}

function landRefused(plan: Plan, refusal: doom.IntentRefusal, rev: number): Answer {
  const { at, change: _change, ...rest } = refusal
  const answer = doomRefused(rest, { rev })
  const operation = at === undefined ? undefined : plan.intentOps[at]
  return nothingLanded(
    operation === undefined ? answer.fields : opRefusal(plan, operation.op, operation.verb, answer.fields).fields,
  )
}

async function screenshots(plan: Plan, host: DeckHost) {
  const images: string[] = []
  const shown: string[] = []
  const notes: string[] = []
  const sheets: string[][] = []
  if (plan.shots.length === 0 && !plan.wholeDeck) return { images, shown, notes, sheets }
  const now = await host.open(plan.opened.deck)
  if (!now.ok || host.screenshots === undefined)
    return { images, shown, sheets, notes: ["No screenshots: the deck could not be painted."] }
  const most = plan.shotLimit ?? shotsPerCall
  const asked = plan.shots.slice(0, most)
  const wanted = asked.filter((slide) => doom.onDeck(now.fold.nodes, slide))
  for (const slide of asked)
    if (!wanted.includes(slide)) notes.push(`No screenshot of ${slide}: it is no longer on the deck.`)
  if (plan.shots.length > asked.length)
    notes.push(`Screenshots of the first ${String(most)} slides asked for only. Ask for the rest in another call.`)
  const deck = plan.wholeDeck ? doom.slidesOf(now.fold).map(({ id }) => id) : []
  if (wanted.length === 0 && deck.length === 0) return { images, shown, notes, sheets }
  const { shots, sheeted } = await shotsWithDeck(host.screenshots, now, wanted, deck, plan.shotWidth)
  if (shots === "no painter" || sheeted === "no painter")
    return {
      images,
      shown,
      sheets,
      status: "no-painter",
      notes: [
        ...notes,
        "No screenshots: screenshots come from an AirDesign tab with this deck open, and none is open. Use get for measured boxes and problems, or ask the person to open the deck.",
      ],
    }
  const waiting: string[] = []
  for (const slide of wanted) {
    const shot = shots.get(slide)
    if (typeof shot === "string") {
      images.push(shot)
      shown.push(slide)
    } else if (shot === undefined) waiting.push(slide)
    else if (shot.failure === "refused") notes.push(shot.note)
    else notes.push(`A font could not load for ${slide}, so it has no screenshot.`)
  }
  if (waiting.length > 0)
    notes.push(
      `No screenshot of ${waiting.join(", ")} yet: the open AirDesign tab did not paint it in time. Use get for measured boxes and problems.`,
    )
  if (deck.length > 0) {
    const laid = await contactSheets(host, now.fold, deck, sheeted)
    images.push(...laid.images)
    sheets.push(...laid.sheets)
    notes.push(...laid.notes)
  }
  return { images, shown, notes, sheets, rev: now.rev }
}

function leadOf(landed: Landed | undefined, shared: boolean): string {
  if (landed === undefined && shared) return `${sharingChanged} The deck did not.`
  if (landed === undefined) return "Nothing changed: the script only read the deck."
  if (landed.unchanged === true) return "Nothing changed: the deck already holds every value the script set."
  return "Landed as one undo step."
}

function lastEditedSlide(plan: Plan, { after, edit }: doom.IntentEdit): doom.NodeId | undefined {
  for (let at = edit.writes.length - 1; at >= 0; at -= 1) {
    const write = edit.writes[at]
    if (write === undefined || !plan.changedWrites.has(write)) continue
    const slide = doom.slideOf(after, write.node) ?? doom.slideOf(plan.opened.fold, write.node)
    if (slide !== undefined && doom.onDeck(after.nodes, slide)) return slide
  }
  return undefined
}

async function create(creation: Creation, once: string, host: DeckHost) {
  if (creation.template === undefined) return host.create(creation.name, creation.theme, creation.format, once)
  return host.createFromTemplate(creation.template, creation.name, once)
}

type Input = Extract<ReturnType<typeof readExecute>, { readonly ok: true }>

const deckFirst = "The deck is made before this operation runs."

async function makeDeck(creation: Creation, once: string, host: DeckHost): Promise<Answer | Opened> {
  const refusal = await unadmitted(host, "deck")
  if (refusal !== undefined) return refusal
  const deck = await create(creation, once, host)
  if (!deck.ok && deck.refusal === "missing") return refused("field", { field: "template", note: templateMissing })
  if (!deck.ok && deck.refusal === "images") return refused("field", { field: "template", note: templateImagesMissing })
  if (!deck.ok) return hostRefused(deck)
  return deck
}

async function createdFields(creation: Creation, deck: Opened) {
  await wordsAhead(
    deck.fold,
    doom.slidesOf(deck.fold).map(({ id }) => id),
  )
  return {
    ...readAnswer(deck, {}).fields,
    ...(creation.template === undefined ? {} : { template: creation.template }),
    ...(creation.retired === undefined ? {} : { retired: creation.retired }),
  }
}

async function createThenRun(
  creation: Creation,
  input: Input,
  agent: Agent,
  once: string,
  host: DeckHost,
  pendingFonts: ReadonlySet<string>,
): Promise<Answer> {
  const deck = await makeDeck(creation, once, host)
  if (!("fold" in deck)) return deck
  let passed = false
  const ran = await executeOn(deck, input, agent, once, host, pendingFonts, {
    made: () => !passed && (passed = true),
  })
  const note = String(ran.fields.note)
  if (!ran.ok)
    return {
      ...ran,
      fields: {
        ...ran.fields,
        deck: deck.deck,
        note: `Made deck ${deck.deck}: send its id, without createDeck. ${note}`,
      },
    }
  return { ...ran, fields: { ...(await createdFields(creation, deck)), ...ran.fields, note: `Made the deck. ${note}` } }
}

async function createFromScript(
  input: Input,
  agent: Agent,
  once: string,
  host: DeckHost,
  pendingFonts: ReadonlySet<string>,
): Promise<Answer> {
  const { script } = input
  const made: { current?: Creation } = {}
  let failure: Answer | undefined
  let declined: { op: number; said: string; answer: Readonly<Record<string, unknown>> } | undefined
  let ops = 0
  let shared = false
  let deckless = false
  let account = false
  let deckNeeded = false
  let limited = false
  const operation = async (verb: string, fields: unknown): Promise<OpAnswer> => {
    ops += 1
    if (givesLimit(fields)) limited = true
    if (deckNeeded) return { ok: false, message: deckFirst }
    const called = operationOf(verb)
    if (called?.deck === undefined && called?.readsNoDeck !== true && made.current !== undefined && !account) {
      deckNeeded = true
      return { ok: false, message: deckFirst }
    }
    if (called?.deck === undefined && called?.readsNoDeck === true) {
      deckless = true
      try {
        return { ok: true, value: await runDeckless(ops, verb as Verb, fields) }
      } catch (thrown) {
        if (!(thrown instanceof OpRefused)) throw thrown
        declined = { op: ops, said: thrown.said, answer: thrown.answer }
        return { ok: false, message: thrown.message }
      }
    }
    if (called?.deck === undefined || called.deck === "needed") {
      const plain = "Send a deck id to read or edit a deck."
      failure = refused("field", {
        note: deckless
          ? `Operation ${String(ops)} (${verb}) reads a deck: send a deck id to read or edit a deck.`
          : plain,
      })
      return { ok: false, message: String(failure.fields.note) }
    }
    if (called.name !== "createDeck") account = true
    const refuse = (answer: Answer): never => {
      failure = called.labels === false ? answer : told(false, opSaid(ops, verb, answer).fields)
      throw new Declined()
    }
    const share = () => {
      shared = true
    }
    try {
      return { ok: true, value: await called.run(accountContext(host, undefined, refuse, share, made), fields) }
    } catch (thrown) {
      if (!(thrown instanceof Declined)) throw thrown
      return { ok: false, message: String(failure!.fields.note) }
    }
  }
  const end = await scripts.run({ account: host.account, script, hidden: hiddenFrom(host), operation })
  if (deckNeeded && made.current !== undefined)
    return createThenRun(made.current, input, agent, once, host, pendingFonts)
  if (!end.ok) {
    const failed =
      failure !== undefined
        ? { refused: { op: ops, said: String(failure.fields.note), answer: failure.fields } }
        : declined !== undefined
          ? { refused: declined }
          : {}
    return stopped({ ops, ...failed }, end, script)
  }
  if (failure !== undefined) return failure
  const kept = resultOf(end, resultRoom(limited))
  const logs = end.logs.length === 0 ? {} : { logs: end.logs }
  const creation = made.current
  if (creation === undefined) {
    if (ops === 0)
      return refused("field", {
        note: "Use createDeck({ name }) or createDeck({ template }), or send a deck id.",
      })
    const cut = kept.cut === undefined ? "" : ` ${kept.cut}`
    const lead = shared
      ? sharingChanged
      : account
        ? "Nothing changed: the script only read templates."
        : "Nothing changed: the script read no deck."
    return answered(`${lead}${cut}`, {
      ok: true,
      ...(kept.result === undefined ? {} : { result: kept.result }),
      ...logs,
    })
  }
  const deck = await makeDeck(creation, once, host)
  if (!("fold" in deck)) return deck
  return told(true, { ...(await createdFields(creation, deck)), ...kept, ...logs })
}

export async function executeTool(
  raw: unknown,
  agent: Agent,
  once: string,
  host: DeckHost,
  pendingFonts: ReadonlySet<string>,
): Promise<Answer> {
  const named = readNamedDeck(raw)
  if (!named.ok && named.refusal === "deck") return refused("deck")
  const opened = named.ok ? await host.open(named.deck) : undefined
  if (opened?.ok === false) return hostRefused(opened)
  if (opened !== undefined && !(await noted(host, opened.deck))) return refused("store")
  const input = readExecute(summaryCut(raw))
  if (!input.ok) {
    const { ok: _ok, refusal, ...detail } = input
    return refused(refusal, detail)
  }
  if (opened === undefined) {
    if (input.runId !== undefined) return refused("field", { note: "Send a deck id with runId." })
    return createFromScript(input, agent, once, host, pendingFonts)
  }
  const { runId, ...rest } = input
  const dropped = runId !== undefined && !opened.fold.runs.has(runId) ? runId : undefined
  try {
    if (dropped === undefined) return await executeOn(opened, input, agent, once, host, pendingFonts)
    return await executeOn(opened, rest, agent, once, host, pendingFonts, { dropped })
  } finally {
    await host.releaseImages?.(opened.deck).catch(() => undefined)
  }
}

async function executeOn(
  opened: Opened,
  input: Input,
  agent: Agent,
  once: string,
  host: DeckHost,
  pendingFonts: ReadonlySet<string>,
  { dropped, made }: { readonly dropped?: string; readonly made?: () => boolean } = {},
): Promise<Answer> {
  const landedRev = await host.landedAt(opened.deck, once).catch(() => null)
  if (landedRev === null) return refused("store")
  const again =
    landedRev === undefined ? undefined : await landedBefore(opened, { once, rev: landedRev }, host, input.runId)
  if (again !== undefined)
    return answered(`This call landed before, at rev ${String(again.rev)}.`, {
      ok: true,
      deck: opened.deck,
      rev: again.rev,
      runId: input.runId ?? onceIds(once).run,
      problems: listed(again.problems.problems),
    })
  const lastRead = await host.agentReads.last(opened.deck, agent.id).catch(() => null)
  if (lastRead === null) return refused("store")
  await loadModels(host, opened)
  const plan = newPlan(opened, host, once, agent, input.runId, pendingFonts)
  const end = await scripts.run({
    account: host.account,
    script: input.script,
    hidden: hiddenFrom(host),
    operation: async (verb, fields) => {
      if (verb !== "createDeck" || made?.() !== true) return answerOp(plan, verb, fields)
      plan.ops += 1
      return { ok: true, value: undefined }
    },
  })
  if (!end.ok) {
    const first = plan.refused
    const later =
      first === undefined || end.message !== String(first.answer.note)
        ? undefined
        : await laterFaults(plan, (checked) => newPlan(opened, checked, once, agent, input.runId, pendingFonts), {
            script: input.script,
            run: scripts.run,
            answer: answerOp,
          })
    return withFetched(stopped(plan, end, input.script, later), plan.found)
  }
  const compiled =
    plan.intents.length === 0
      ? undefined
      : plan.session.finish(await leavingMeasure(host, [opened.fold, plan.view], plan.intents))
  if (compiled !== undefined && "refused" in compiled) return landRefused(plan, compiled, opened.rev)
  const crossing = await crossed(host, opened.deck, compiled?.edit, plan.found)
  if ("fields" in crossing) return crossing
  if (lastRead === undefined || (compiled === undefined && plan.read)) {
    try {
      await host.agentReads.remember(opened.deck, agent.id, opened.fold.rev)
    } catch {
      return refused("store")
    }
  }
  const sent = compiled === undefined ? undefined : await landEdit(opened, compiled, host, lastRead ?? opened.fold.rev)
  if (sent !== undefined && !("landed" in sent)) return nothingLanded(sent.fields)
  const landed = sent
  await marked(crossing, landed)
  const shots = await screenshots(plan, host)
  const exports = await exported(plan, host)
  const slide = compiled === undefined || shots.shown.length > 0 ? undefined : lastEditedSlide(plan, compiled)
  const rev = landed?.rev ?? opened.rev
  const runId = landed === undefined || landed.unchanged === true ? input.runId : plan.run
  const kept = resultOf(end, resultRoom(plan.limited))
  const note = [
    ...(dropped === undefined ? [] : [`This deck has no run "${dropped}", so the call ran without it.`]),
    leadOf(landed, plan.shared === true),
    ...(plan.swapped.length === 0
      ? []
      : [`${plan.swapped.join(" ")} Change one with update({ target, props }) or update({ target, box }).`]),
    ...(landed === undefined ? [] : problemsNote(landed.problems)),
    ...(runId === undefined ? [] : ["Send runId with your next call, and to airdesign_stop_run when you are done."]),
    ...shots.notes,
    ...exports.notes,
    ...(kept.cut === undefined ? [] : [kept.cut]),
  ].join(" ")
  const result = withOtherRuns(
    answered(note, {
      ok: true,
      deck: opened.deck,
      rev,
      ...(runId === undefined ? {} : { runId }),
      ...(plan.names.size === 0 ? {} : { names: Object.fromEntries(plan.names) }),
      ...(plan.retired === undefined ? {} : { retired: plan.retired }),
      ...(plan.swapped.length === 0 ? {} : { swapped: plan.swapped }),
      problems: landed === undefined ? [] : listed(landed.problems.problems),
      ...(landed?.unchanged === true ? { unchanged: true } : {}),
      ...(landed === undefined || landed.bakedLayouts.length === 0 ? {} : { bakedLayouts: landed.bakedLayouts }),
      ...(kept.result === undefined ? {} : { result: kept.result }),
      ...fetchedOf(plan.found),
      ...(end.logs.length === 0 ? {} : { logs: end.logs }),
      ...(shots.shown.length === 0 ? {} : { screenshots: shots.shown }),
      ...(shots.sheets.length === 0 ? {} : { sheets: shots.sheets }),
      ...(shots.status === undefined ? {} : { screenshotStatus: shots.status }),
      ...(shots.rev === undefined || shots.rev === rev || shots.images.length === 0
        ? {}
        : { screenshotRev: shots.rev }),
      ...(exports.files.length === 0 ? {} : { exports: exports.files }),
      ...(slide === undefined ? {} : { slide }),
    }),
    opened.fold,
    agent.id,
  )
  if (landed !== undefined && landed.unchanged !== true) tellRedraws(host, plan.redraws)
  return { ...result, screenshots: shots.images }
}
