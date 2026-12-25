import { photoShadowName, type PhotoRecipe, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { type EditorClient, type HeldUndo, holdUndo, intentWrites } from "../deck-session/index"
import type { PhotoAsk, PhotoRefusal } from "./photo-ask"
import { type PhotoChange, type PhotoPart, untouched } from "./photo-changes"
import { imageOn } from "./photo-on"

export type PhotoKnown = { readonly original: StoredPicture; readonly recipe: PhotoRecipe }
export type PhotoJob = {
  readonly id: number
  readonly node: doom.NodeId
  readonly part: PhotoPart | "original"
  readonly started: number
}
export type PhotoEnd = "done" | "same" | "dropped" | "cancelled" | "refused"

type Asked = Pick<PhotoJob, "node" | "part"> & { readonly apply: PhotoChange }
type Running = PhotoJob & {
  readonly apply: PhotoChange
  from: StoredPicture
  stop: AbortController
  hold?: HeldUndo
  end?: PhotoEnd
}
type Preview = {
  readonly made: Promise<StoredPicture | undefined>
  readonly stop: AbortController
  wanted: number
  done: boolean
}

type PhotoDeskOptions = {
  readonly client: Pick<EditorClient, "view" | "push" | "subscribe">
  readonly ask: PhotoAsk
  readonly show: (asset: StoredPicture) => Promise<void>
  readonly landing: (node: doom.NodeId, from: StoredPicture, to: StoredPicture) => void
  readonly upload: () => Promise<void>
  readonly refused: (refusal: PhotoRefusal, part: PhotoJob["part"]) => void
  readonly now: () => number
  readonly pause: (ms: number, signal: AbortSignal) => Promise<void>
}

const again = 3_000
const seldom = 30_000
const patience = 300_000
const previewsKept = 24

export function shadowUnder(view: doom.Doom, picture: doom.NodeId): doom.NodeId | undefined {
  const node = view.nodes.get(picture)
  const parent = doom.parentOf(node)?.id
  if (node === undefined || parent === undefined) return undefined
  const siblings = doom.childrenOf(view, parent)
  const under = siblings[siblings.findIndex(({ id }) => id === picture) - 1]
  return under !== undefined && doom.propOf(under, "name") === photoShadowName(doom.propOf(node, "name"))
    ? under.id
    : undefined
}

function repaintWrites(
  view: doom.Doom,
  { node, from }: Pick<Running, "node" | "from">,
  to: StoredPicture,
  cut: { readonly was: boolean; readonly now: boolean },
) {
  const shadow = cut.was && !cut.now ? shadowUnder(view, node) : undefined
  return intentWrites(view, [
    { op: "repaint", target: node, from, to, ...(cut.was === cut.now ? {} : { card: cut.was }) },
    ...(shadow === undefined ? [] : [{ op: "remove" as const, targets: [shadow] }]),
  ])
}

export function openPhotoDesk({ client, ask, show, landing: passes, upload, refused, now, pause }: PhotoDeskOptions) {
  const known = new Map<StoredPicture, PhotoKnown>()
  const reading = new Map<StoredPicture, ReturnType<PhotoAsk["recipe"]>>()
  const previews = new Map<string, Preview>()
  const listeners = new Set<() => void>()
  let running: readonly Running[] = []
  let landing: { readonly node: doom.NodeId; readonly asset: StoredPicture } | undefined
  let next = 0
  let version = 0

  const told = () => {
    version += 1
    for (const listener of listeners) listener()
  }

  function finish(job: Running, end: PhotoEnd) {
    if (job.end !== undefined) return
    job.end = end
    job.stop.abort()
    job.hold?.release()
    running = running.filter((each) => each !== job)
    told()
  }

  function look() {
    const view = client.view()
    for (const job of running) {
      const shown = imageOn(view, job.node)?.asset
      if (shown === job.from) continue
      if (shown === undefined || landing?.node !== job.node || landing.asset !== shown) finish(job, "dropped")
      else {
        job.from = shown
        job.stop.abort()
        job.stop = new AbortController()
      }
    }
  }

  async function read(asset: StoredPicture) {
    const held = known.get(asset)
    if (held !== undefined) return { ok: true as const, ...held }
    const asked = reading.get(asset) ?? ask.recipe(asset)
    reading.set(asset, asked)
    const answer = await asked
    reading.delete(asset)
    if (answer.ok) remember(asset, { original: answer.original, recipe: answer.recipe })
    return answer
  }

  async function follow(asset: StoredPicture, signal: AbortSignal) {
    for (let wait = again; !signal.aborted; wait = Math.min(seldom, wait * 2)) {
      const answer = await read(asset)
      if (answer.ok || answer.refusal === "owner") return
      await pause(wait, signal)
    }
  }

  function remember(asset: StoredPicture, made: PhotoKnown) {
    known.set(asset, made)
    told()
  }

  const keep = (asset: StoredPicture, { original }: PhotoKnown, recipe: PhotoRecipe) =>
    remember(asset, { original, recipe: asset === original ? {} : recipe })

  function land(job: Running, asset: StoredPicture, was: PhotoRecipe, recipe: PhotoRecipe): PhotoEnd {
    const made = repaintWrites(client.view(), job, asset, {
      was: was.cutOut !== undefined,
      now: recipe.cutOut !== undefined,
    })
    if (made === null) return "dropped"
    running = running.filter((each) => each !== job)
    landing = { node: job.node, asset }
    passes(job.node, job.from, asset)
    job.hold?.landing()
    try {
      return client.push(made.writes).ok ? "done" : "refused"
    } finally {
      job.hold?.release()
      look()
      landing = undefined
    }
  }

  async function run(job: Running): Promise<PhotoEnd> {
    let uploaded = false
    const refuse = (refusal: PhotoRefusal): PhotoEnd => {
      if (job.end !== undefined) return job.end
      refused(refusal, job.part)
      return "refused"
    }
    while (job.end === undefined) {
      const { from, stop } = job
      const held = await read(from)
      if (job.end !== undefined) break
      if (job.from !== from) continue
      if (!held.ok) return refuse(held.refusal)
      const recipe = job.apply(held.recipe)
      if (doom.sameValue(recipe, held.recipe)) return "same"
      const answer = await ask.bake(from, recipe, stop.signal)
      if (job.end !== undefined) break
      if (job.from !== from) continue
      if (!answer.ok) {
        if (answer.refusal === "missing" && !uploaded) {
          uploaded = true
          await upload()
        } else if (answer.refusal !== "waiting") return refuse(answer.refusal)
        else if (now() - job.started >= patience) return refuse("late")
        else await pause(again, stop.signal)
        continue
      }
      keep(answer.asset, held, answer.recipe)
      if (answer.asset === from) return doom.sameValue(answer.recipe, held.recipe) ? "same" : "done"
      await show(answer.asset)
      if (job.end !== undefined) break
      if (job.from !== from) continue
      return land(job, answer.asset, held.recipe, recipe)
    }
    return job.end ?? "dropped"
  }

  async function change({ node, part, apply }: Asked): Promise<PhotoEnd> {
    const from = imageOn(client.view(), node)?.asset
    if (from === undefined) return "dropped"
    for (const job of running)
      if (job.node === node && (part === "original" || job.part === part || job.part === "original"))
        finish(job, "cancelled")
    const job: Running = { id: next++, node, part, apply, from, started: now(), stop: new AbortController() }
    running = [...running, job]
    job.hold = holdUndo(client, () => finish(job, "cancelled"))
    told()
    finish(job, await run(job))
    return job.end!
  }

  function wanted(key: string, preview: Preview, signal: AbortSignal) {
    preview.wanted += 1
    signal.addEventListener(
      "abort",
      () => {
        preview.wanted -= 1
        if (preview.wanted > 0 || preview.done) return
        preview.stop.abort()
        if (previews.get(key) === preview) previews.delete(key)
      },
      { once: true },
    )
    return preview.made
  }

  async function preview(
    asset: StoredPicture,
    apply: PhotoChange,
    signal: AbortSignal,
  ): Promise<StoredPicture | undefined> {
    const held = await read(asset)
    if (!held.ok || signal.aborted) return undefined
    const recipe = apply(held.recipe)
    if (Object.keys(recipe).length === 0 || doom.sameValue(recipe, held.recipe)) {
      const plain = doom.sameValue(recipe, held.recipe) ? asset : held.original
      await show(plain)
      return plain
    }
    const key = JSON.stringify([held.original, recipe])
    const known = previews.get(key)
    if (known !== undefined) return wanted(key, known, signal)
    if (previews.size >= previewsKept) previews.delete(previews.keys().next().value!)
    const stop = new AbortController()
    const made = ask.bake(asset, recipe, stop.signal).then(async (answer) => {
      if (!answer.ok) {
        if (previews.get(key)?.stop === stop) previews.delete(key)
        return undefined
      }
      keep(answer.asset, held, answer.recipe)
      await show(answer.asset)
      return answer.asset
    })
    const making: Preview = { made, stop, wanted: 0, done: false }
    previews.set(key, making)
    void made.then(() => {
      making.done = true
    })
    return wanted(key, making, signal)
  }

  const leave = client.subscribe(look)
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    version: () => version,
    jobs: (): readonly PhotoJob[] => running,
    known: (asset: StoredPicture | undefined) => (asset === undefined ? undefined : known.get(asset)),
    follow,
    change,
    original: (node: doom.NodeId) => change({ node, part: "original", apply: untouched }),
    preview,
    cancel: (id: number) => {
      const job = running.find((each) => each.id === id)
      if (job !== undefined) finish(job, "cancelled")
    },
    close: () => {
      leave()
      for (const job of running) finish(job, "cancelled")
      for (const { stop, done } of previews.values()) if (!done) stop.abort()
    },
  }
}

export type PhotoDesk = ReturnType<typeof openPhotoDesk>
