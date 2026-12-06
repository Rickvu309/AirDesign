import { readCreateDeck, readExecute, readNamedDeck, shareVerbs, type SlideFormat } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { style, styles } from "@airdesign/taste"

import { answered, doomRefused, hostRefused, refused, told, unadmitted, type Answer } from "./answer.js"
import { resultChars, scriptLimits, shotsPerCall } from "./budget.js"
import { readAnswer } from "./deck-read.js"
import type { DeckHost, Opened } from "./deck-host.js"
import { OpRefused, newPlan, opRefusal, runOperation, type Plan } from "./execute-ops.js"
import { verbs, type Verb } from "./verb-fields.js"
import { landEdit, landedBefore, type Agent, type Landed } from "./land-edit.js"
import { leavingMeasure } from "./leaving-measure.js"
import { judged, looksOf, problemsNote } from "./problems-answer.js"
import { onceIds } from "./once-ids.js"
import { withOtherRuns } from "./other-runs.js"
import { scriptPool, type OpAnswer, type ScriptEnd } from "./script-pool.js"
import { isShareVerb, runShareOp } from "./share-ops.js"
import { runUploadLink, uploadVerb } from "./upload-link.js"
import {
  isTemplateVerb,
  runTemplateOp,
  templateImagesMissing,
  templateMissing,
  templatePublishFirst,
  templateVerbs,
} from "./template-ops.js"

const scripts = scriptPool([...verbs, ...templateVerbs, ...shareVerbs, uploadVerb, "createDeck"])
const sharingChanged = "Sharing changed as each call ran."

function opSaid(op: number, verb: string, answer: Answer): { said: string; fields: Readonly<Record<string, unknown>> } {
  const said = String(answer.fields.note)
  return { said, fields: { ...answer.fields, op, verb, note: `Operation ${String(op)} (${verb}): ${said}` } }
}

async function answerOp(plan: Plan, verb: string, fields: unknown): Promise<OpAnswer> {
  try {
    if (isTemplateVerb(verb)) {
      plan.ops += 1
      const found = await runTemplateOp(plan.host, verb, fields)
      if (found.ok) return found
      throw new OpRefused(opSaid(plan.ops, verb, found.answer))
    }
    if (isShareVerb(verb)) {
      plan.ops += 1
      const done = await runShareOp(plan.host, verb, fields, plan.opened.deck)
      if (!done.ok) throw new OpRefused(opSaid(plan.ops, verb, done.answer))
      if (verb !== "people") plan.shared = true
      return done
    }
    if (verb === uploadVerb) {
      plan.ops += 1
      const link = await runUploadLink(plan.host, plan.opened.deck, fields)
      if (!link.ok) throw new OpRefused(opSaid(plan.ops, verb, link.answer))
      return link
    }
    if (verb === "createDeck") {
      plan.ops += 1
      const said = "Omit the deck id when calling createDeck."
      throw new OpRefused({ said, fields: refused("field", { note: said }).fields })
    }
    return { ok: true, value: await runOperation(plan, verb as Verb, fields) }
  } catch (thrown) {
    if (!(thrown instanceof OpRefused)) throw thrown
    plan.refused = { op: plan.ops, said: thrown.said, answer: thrown.answer }
    return { ok: false, message: thrown.message }
  }
}

function unreadHint(end: { readonly name?: string | undefined; readonly message?: string | undefined }): string {
  if (end.name !== "ReferenceError") return ""
  if (/is not initialized/u.test(end.message ?? ""))
    return " A line that starts with [ or ( continues the line above it, so the value is read before its const line ends: end the line above with a semicolon."
  return " Each script starts fresh: names from earlier calls are gone, so use the ids their answers gave, as strings."
}

function at(line: number | undefined): string {
  return line === undefined ? "" : ` at line ${String(line)}`
}

function stopped(plan: Pick<Plan, "ops" | "refused">, end: Extract<ScriptEnd, { ok: false }>): Answer {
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
      note: `Nothing landed. The script ran past ${String(scriptLimits.ms / 1000)} seconds${reached} and was stopped. Look for a loop that never ends.`,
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
    return told(false, { ...refusal.answer, ...line, note: `Nothing landed. ${note}`, ...logs })
  }
  return told(false, {
    ok: false,
    refusal: "script",
    ...line,
    note: `Nothing landed. The script threw ${end.name ?? "Error"}: ${end.message ?? ""}${at(end.line)}.${unreadHint(end)}`,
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

function resultOf(end: Extract<ScriptEnd, { ok: true }>): { readonly result?: unknown; readonly cut?: string } {
  if (end.result === undefined) return {}
  const text = JSON.stringify(end.result) ?? ""
  if (text.length <= resultChars) return { result: end.result }
  return {
    result: `${text.slice(0, resultChars)}…`,
    cut: `The result was cut at ${resultChars.toLocaleString("en")} characters: return less, or read in parts.`,
  }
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

type Creation = {
  readonly name: string | undefined
  readonly theme: doom.Theme | undefined
  readonly format: SlideFormat | undefined
  readonly template: string | undefined
}

async function readCreation(fields: unknown, host: DeckHost): Promise<Creation | Answer> {
  const parsed = readCreateDeck(fields === undefined ? {} : fields)
  if (!parsed.ok) {
    const { ok: _ok, refusal, ...detail } = parsed
    return refused(refusal, detail)
  }
  if (parsed.template !== undefined) {
    const found = await host.template(parsed.template)
    if (found.ok && found.template.publishedRev === null)
      return refused("field", { field: "template", note: templatePublishFirst })
    if (found.ok) return { name: parsed.name, theme: undefined, format: undefined, template: parsed.template }
    return found.refusal === "missing"
      ? refused("field", { field: "template", note: templateMissing })
      : hostRefused(found)
  }
  const chosen = style(parsed.style)
  if (parsed.style !== undefined && chosen === undefined)
    return refused("field", { field: "style", fault: "form", form: styles.map(({ id }) => id).join(", ") })
  return { name: parsed.name, theme: chosen?.theme, format: parsed.format, template: undefined }
}

async function create(creation: Creation, once: string, host: DeckHost) {
  if (creation.template === undefined) return host.create(creation.name, creation.theme, creation.format, once)
  return host.createFromTemplate(creation.template, creation.name, once)
}

async function createFromScript(script: string, once: string, host: DeckHost): Promise<Answer> {
  let creation: Creation | undefined
  let failure: Answer | undefined
  let ops = 0
  let shared = false
  const operation = async (verb: string, fields: unknown): Promise<OpAnswer> => {
    ops += 1
    if (isShareVerb(verb)) {
      const done = await runShareOp(host, verb, fields, undefined)
      if (done.ok) {
        if (verb !== "people") shared = true
        return done
      }
      failure = told(false, opSaid(ops, verb, done.answer).fields)
    } else if (isTemplateVerb(verb)) {
      const found = await runTemplateOp(host, verb, fields)
      if (found.ok) return found
      failure = told(false, opSaid(ops, verb, found.answer).fields)
    } else if (verb !== "createDeck") {
      failure = refused("field", { note: "Send a deck id to read or edit a deck." })
    } else if (creation !== undefined) {
      failure = refused("field", { note: "Call createDeck once per script." })
    } else {
      const read = await readCreation(fields, host)
      if (!("fields" in read)) {
        creation = read
        return { ok: true, value: undefined }
      }
      failure = read
    }
    return { ok: false, message: String(failure.fields.note) }
  }
  const end = await scripts.run({ account: host.account, script, operation })
  if (!end.ok) {
    const failed =
      failure === undefined ? {} : { refused: { op: ops, said: String(failure.fields.note), answer: failure.fields } }
    return stopped({ ops, ...failed }, end)
  }
  if (failure !== undefined) return failure
  const kept = resultOf(end)
  const logs = end.logs.length === 0 ? {} : { logs: end.logs }
  if (creation === undefined) {
    if (ops === 0)
      return refused("field", {
        note: "Use createDeck({ name, style }) or createDeck({ template }), or send a deck id.",
      })
    const cut = kept.cut === undefined ? "" : ` ${kept.cut}`
    const lead = shared ? sharingChanged : "Nothing changed: the script only read templates."
    return answered(`${lead}${cut}`, {
      ok: true,
      ...(kept.result === undefined ? {} : { result: kept.result }),
      ...logs,
    })
  }
  const refusal = await unadmitted(host, "deck")
  if (refusal !== undefined) return refusal
  const made = await create(creation, once, host)
  if (!made.ok && made.refusal === "missing") return refused("field", { field: "template", note: templateMissing })
  if (!made.ok && made.refusal === "images") return refused("field", { field: "template", note: templateImagesMissing })
  if (!made.ok) return hostRefused(made)
  const result = readAnswer(made, {})
  return told(result.ok, {
    ...result.fields,
    ...(creation.template === undefined ? {} : { template: creation.template }),
    ...kept,
    ...logs,
  })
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
  const input = readExecute(raw)
  if (!input.ok) {
    const { ok: _ok, refusal, ...detail } = input
    return refused(refusal, detail)
  }
  if (opened === undefined) {
    if (input.runId !== undefined) return refused("field", { note: "Send a deck id with runId." })
    return createFromScript(input.script, once, host)
  }
  try {
    return await executeOn(opened, input, agent, once, host, pendingFonts)
  } finally {
    await host.releaseImages?.(opened.deck).catch(() => undefined)
  }
}

async function executeOn(
  opened: Opened,
  input: Extract<ReturnType<typeof readExecute>, { readonly ok: true }>,
  agent: Agent,
  once: string,
  host: DeckHost,
  pendingFonts: ReadonlySet<string>,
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
      ...judged(again.problems.problems),
    })
  const lastRead = await host.agentReads.last(opened.deck, agent.id).catch(() => null)
  if (lastRead === null) return refused("store")
  const plan = newPlan(opened, host, once, agent, input.runId, pendingFonts)
  const end = await scripts.run({
    account: host.account,
    script: input.script,
    operation: (verb, fields) => answerOp(plan, verb, fields),
  })
  if (!end.ok) return stopped(plan, end)
  const compiled =
    plan.intents.length === 0
      ? undefined
      : plan.session.finish(await leavingMeasure(host, [opened.fold, plan.view], plan.intents))
  if (compiled !== undefined && "refused" in compiled) return landRefused(plan, compiled, opened.rev)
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
  const shots = await screenshots(plan, host)
  const slide = compiled === undefined || shots.shown.length > 0 ? undefined : lastEditedSlide(plan, compiled)
  const rev = landed?.rev ?? opened.rev
  const runId = landed === undefined || landed.unchanged === true ? input.runId : plan.run
  const kept = resultOf(end)
  const note = [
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
      ...(landed === undefined ? { problems: [] } : judged(landed.problems.problems)),
      ...(landed === undefined || looksOf(landed.problems).length === 0 ? {} : { look: looksOf(landed.problems) }),
      ...(landed?.unchanged === true ? { unchanged: true } : {}),
      ...(landed === undefined || landed.bakedLayouts.length === 0 ? {} : { bakedLayouts: landed.bakedLayouts }),
      ...(kept.result === undefined ? {} : { result: kept.result }),
      ...(end.logs.length === 0 ? {} : { logs: end.logs }),
      ...(shots.shown.length === 0 ? {} : { screenshots: shots.shown }),
      ...(shots.status === undefined ? {} : { screenshotStatus: shots.status }),
      ...(shots.rev === undefined || shots.rev === rev || shots.shown.length === 0 ? {} : { screenshotRev: shots.rev }),
      ...(slide === undefined ? {} : { slide }),
    }),
    opened.fold,
    agent.id,
  )
  return { ...result, screenshots: shots.images }
}
