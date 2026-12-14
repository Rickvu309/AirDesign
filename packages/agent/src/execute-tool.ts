import { readExecute, readNamedDeck, type DeckId } from "@airdesign/catalog"
import { summaryCut } from "./summary-cut.js"
import * as doom from "@airdesign/doom"

import { answered, doomRefused, hostRefused, refused, told, unadmitted, type Answer } from "./answer.js"
import { scriptLimits, shotsPerCall } from "./budget.js"
import { resultOf } from "./script-result.js"
import { readAnswer } from "./deck-read.js"
import { wordsAhead } from "./agent-read.js"
import type { DeckHost, Opened } from "./deck-host.js"
import { otherJoin, slipNote } from "./script-slip.js"
import { OpRefused, newPlan, opRefusal, runDeckless, runOperation, type Plan } from "./execute-ops.js"
import type { AccountContext, AccountOperation, Creation } from "./operation.js"
import { operationOf, verbs, type Verb } from "./verb-fields.js"
import { landEdit, landedBefore, type Agent, type Landed } from "./land-edit.js"
import { tellRedraws } from "./redraw-truth.js"
import { leavingMeasure } from "./leaving-measure.js"
import { problemsNote, listed } from "./problems-answer.js"
import { onceIds } from "./once-ids.js"
import { withOtherRuns } from "./other-runs.js"
import { scriptPool, type OpAnswer, type ScriptEnd } from "./script-pool.js"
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

async function answerOp(plan: Plan, verb: string, fields: unknown): Promise<OpAnswer> {
  const operation = operationOf(verb)!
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

function at(line: number | undefined): string {
  return line === undefined ? "" : ` at line ${String(line)}`
}

function stopped(plan: Pick<Plan, "ops" | "refused">, end: Extract<ScriptEnd, { ok: false }>, script: string): Answer {
  if (end.stop === "busy")
    return told(false, {
      ok: false,
      refusal: "busy",
      note: "Your account's script queue is busy. Wait for an execute call to finish, then try again.",
    })
  const logs = end.logs.length === 0 ? {} : { logs: end.logs }
  const line = end.line === undefined ? {} : { line: end.line }
  const reached = plan.ops === 0 ? "" : `, after ${String(plan.ops)} operations`
  if (end.stop === "time")
    return told(false, {
      ok: false,
      refusal: "script",
      note:
        end.working === undefined
          ? `Nothing landed. The script ran past ${String(scriptLimits.ms / 1000)} seconds${reached} and was stopped. Look for a loop that never ends.`
          : `Nothing landed. The script ran past ${String(scriptLimits.ms / 1000)} seconds${reached}, while ${end.working} was still working, and was stopped. Name fewer targets or make a smaller change, and send the rest in another call.`,
      ...logs,
    })
  if (end.stop === "crash")
    return told(false, {
      ok: false,
      refusal: "script",
      note: `Nothing landed. The script stopped the sandbox${reached}, most likely by using more than ${String(scriptLimits.memory / 1024 / 1024)} MB.`,
      ...logs,
    })
  const refusal = plan.refused
  if (refusal !== undefined && end.message === String(refusal.answer.note)) {
    const verb = typeof refusal.answer.verb === "string" ? refusal.answer.verb : undefined
    const note =
      verb === undefined ? refusal.said : `Operation ${String(refusal.op)} (${verb})${at(end.line)}: ${refusal.said}`
    return told(false, { ...refusal.answer, ...line, note: `Nothing landed. ${note}${otherJoin(script)}`, ...logs })
  }
  return told(false, {
    ok: false,
    refusal: "script",
    ...line,
    note: `Nothing landed. ${slipNote(script, end.name ?? "Error", end.message ?? "", end.line)}`,
    ...logs,
  })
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
  if (plan.shots.length === 0) return { images, shown, notes }
  const now = await host.open(plan.opened.deck)
  if (!now.ok || host.screenshots === undefined)
    return { images, shown, notes: ["No screenshots: the deck could not be painted."] }
  const wanted = plan.shots.slice(0, shotsPerCall)
  const shots = await host.screenshots(now.deck, now.fold, wanted)
  if (shots === "no painter")
    return {
      images,
      shown,
      status: "no-painter",
      notes: [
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
  if (plan.shots.length > wanted.length)
    notes.push(
      `Screenshots of the first ${String(shotsPerCall)} slides asked for only. Ask for the rest in another call.`,
    )
  return { images, shown, notes, rev: now.rev }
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
  const operation = async (verb: string, fields: unknown): Promise<OpAnswer> => {
    ops += 1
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
  const end = await scripts.run({ account: host.account, script, operation })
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
  const kept = resultOf(end)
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
  const plan = newPlan(opened, host, once, agent, input.runId, pendingFonts)
  const end = await scripts.run({
    account: host.account,
    script: input.script,
    operation: async (verb, fields) => {
      if (verb !== "createDeck" || made?.() !== true) return answerOp(plan, verb, fields)
      plan.ops += 1
      return { ok: true, value: undefined }
    },
  })
  if (!end.ok) return withFetched(stopped(plan, end, input.script), plan.found)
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
  const slide = compiled === undefined || shots.shown.length > 0 ? undefined : lastEditedSlide(plan, compiled)
  const rev = landed?.rev ?? opened.rev
  const runId = landed === undefined || landed.unchanged === true ? input.runId : plan.run
  const kept = resultOf(end)
  const note = [
    ...(dropped === undefined ? [] : [`This deck has no run "${dropped}", so the call ran without it.`]),
    leadOf(landed, plan.shared === true),
    ...(landed === undefined ? [] : problemsNote(landed.problems)),
    ...(runId === undefined ? [] : ["Send runId with your next call, and to airdesign_stop_run when you are done."]),
    ...shots.notes,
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
      problems: landed === undefined ? [] : listed(landed.problems.problems),
      ...(landed?.unchanged === true ? { unchanged: true } : {}),
      ...(landed === undefined || landed.bakedLayouts.length === 0 ? {} : { bakedLayouts: landed.bakedLayouts }),
      ...(kept.result === undefined ? {} : { result: kept.result }),
      ...fetchedOf(plan.found),
      ...(end.logs.length === 0 ? {} : { logs: end.logs }),
      ...(shots.shown.length === 0 ? {} : { screenshots: shots.shown }),
      ...(shots.status === undefined ? {} : { screenshotStatus: shots.status }),
      ...(shots.rev === undefined || shots.rev === rev || shots.shown.length === 0 ? {} : { screenshotRev: shots.rev }),
      ...(slide === undefined ? {} : { slide }),
    }),
    opened.fold,
    agent.id,
  )
  if (landed !== undefined && landed.unchanged !== true) tellRedraws(host, plan.redraws)
  return { ...result, screenshots: shots.images }
}
