import type { StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { type Announcement, Announcer } from "@/components/ui/announcer"
import { photoCopy } from "@/copy/photo-copy"
import { composing, typing } from "@/lib/composing"
import { useMediaQuery } from "@/lib/screen-layout"
import { holdUndo } from "../deck-session/index"
import { type HeldValues, useHeldValues } from "./held-values"
import { brushSizes, CropBar, EraseBar, LightBar, LookBar, MainBar, type PhotoTool } from "./photo-bars"
import {
  lightByHand,
  lightShare,
  marksMost,
  type PhotoChange,
  type PhotoPart,
  withCut,
  withErased,
  withLight,
  withLook,
  withTurn,
  without,
} from "./photo-changes"
import { chippedJobs, isSlow, OriginalTag, PhotoChip } from "./photo-chip"
import { type PhotoEnd, shadowUnder } from "./photo-desk"
import "./photo-edit.css"
import type { PhotoHost } from "./photo-host"
import { photoOn } from "./photo-on"
import type { BarSize } from "./photo-parts"
import { markOf, type Stroke, turnedGrowth } from "./photo-shape"
import { BrushLayer, PhotoSurface, StillPhoto, surfaceBox } from "./photo-surface"
import { useStillPhoto } from "./still-photo"
import { tellPhoto, useKnownPhoto, usePhotoDesk } from "./use-photo-desk"
import { type Box, regionOf, usePhotoPlace } from "./use-photo-place"
import { useComparing, useLightPreview, useNatural, useTurnPreview } from "./use-photo-preview"

export { PhotoEdits } from "./photo-edits"

const gap = { plain: 34, open: 16, above: 14, edge: 12 } as const
const noStrokes: readonly Stroke[] = []

function useSay() {
  const [message, setMessage] = useState<Announcement | null>(null)
  const say = useCallback((text: string) => setMessage((held) => ({ text, odd: !(held?.odd ?? true) })), [])
  return { message, say }
}

function PlacedBar({
  under,
  region,
  floor,
  spacing,
  hidden,
  children,
}: {
  readonly under: Box
  readonly region: Box
  readonly floor: number
  readonly spacing: number
  readonly hidden: boolean
  readonly children: ReactNode
}) {
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = bar.current
    if (element === null) return
    const place = () => {
      const { offsetWidth: w, offsetHeight: h } = element
      const below = under.top + under.height + spacing
      const top = below + h > floor - gap.edge ? Math.max(gap.edge, under.top - h - gap.above) : below
      const left = Math.max(gap.edge, Math.min(under.left + under.width / 2 - w / 2, region.width - w - gap.edge))
      element.style.left = `${String(left)}px`
      element.style.top = `${String(top)}px`
    }
    place()
    const sizes = new ResizeObserver(place)
    sizes.observe(element)
    return () => sizes.disconnect()
  }, [under.left, under.top, under.width, under.height, region.width, floor, spacing])
  return (
    <div ref={bar} className="absolute" style={{ visibility: hidden ? "hidden" : undefined }}>
      {children}
    </div>
  )
}

export function PhotoTools(host: PhotoHost) {
  const { client, view, geometry, selected, slideBox, crop } = host
  const phone = crop === undefined
  const finger = useMediaQuery("(pointer: coarse)")
  const size: BarSize = phone ? "phone" : finger ? "finger" : "pointer"
  const { desk, load } = usePhotoDesk(client, host)
  const found = photoOn(view, selected)
  const still = useStillPhoto(client.deck, found)
  const photo = still ? found : undefined
  const known = useKnownPhoto(desk, photo?.asset)
  const recipe = known?.recipe ?? {}
  const place = usePhotoPlace(slideBox, host.slide)
  const { message, say } = useSay()

  const [asked, setAsked] = useState<{ readonly node: doom.NodeId; readonly tool: PhotoTool } | null>(null)
  const tool: PhotoTool | null =
    photo === undefined
      ? null
      : crop?.on === true
        ? "crop"
        : asked?.node === photo.node && !(asked.tool === "crop" && crop !== undefined)
          ? asked.tool
          : null

  const root = useRef<HTMLDivElement>(null)
  const refocus = useRef<string | null>(null)
  useLayoutEffect(() => {
    const wanted = refocus.current
    refocus.current = null
    if (wanted === null) return
    const bar = root.current?.querySelector<HTMLElement>("[data-photo-bar]")
    const button = [...(bar?.querySelectorAll<HTMLElement>("button") ?? [])].find(
      (each) => each.getAttribute("aria-label") === wanted,
    )
    const first = bar?.querySelector<HTMLElement>("[data-photo-first], button")
    ;(button ?? first)?.focus({ preventScroll: true })
  }, [tool])

  const [drawn, setDrawn] = useState<ReadonlyMap<doom.NodeId, readonly Stroke[]>>(new Map())
  const [brush, setBrush] = useState<number>(finger ? brushSizes.finger : brushSizes.pointer)
  const node = photo?.node
  const strokes = (node === undefined ? undefined : drawn.get(node)) ?? noStrokes
  const draw = (on: doom.NodeId, change: (held: readonly Stroke[]) => readonly Stroke[]) =>
    setDrawn((held) => new Map(held).set(on, change(held.get(on) ?? noStrokes)))
  const lights = useHeldValues<doom.NodeId>()
  const turns = useHeldValues<doom.NodeId>()
  useEffect(() => {
    if (node === undefined) return
    return () => {
      draw(node, () => noStrokes)
      lights.drop(node)
      turns.drop(node)
    }
  }, [node, tool])

  const open = (next: PhotoTool) => {
    if (photo === undefined) return
    refocus.current = next === "erase" ? null : ""
    if (next === "crop" && crop !== undefined) crop.start(photo.node)
    else setAsked({ node: photo.node, tool: next })
  }
  const names = {
    erase: photoCopy.erase,
    light: photoCopy.light,
    look: photoCopy.look,
    crop: phone ? photoCopy.straighten : photoCopy.crop,
  } as const
  const close = () => {
    refocus.current = tool === null ? null : names[tool]
    if (tool === "crop" && crop !== undefined) crop.end()
    setAsked(null)
  }

  const change = async (part: PhotoPart | "original", apply: PhotoChange, said?: string): Promise<PhotoEnd> => {
    if (photo === undefined) return "dropped"
    if (isSlow(part) && said === undefined) say(photoCopy.keepWorking(photoCopy.doing[part]))
    const end = await desk.change({ node: photo.node, part, apply })
    if (end === "done") say(said ?? photoCopy.ended[part])
    if (end === "cancelled" && isSlow(part)) say(photoCopy.cancelled)
    if (end === "same" && part !== "original") tellPhoto(photoCopy.same)
    if (end === "dropped" && isSlow(part) && doom.isLive(client.view().nodes.get(photo.node)))
      tellPhoto(photoCopy.changedMeanwhile)
    return end
  }

  const settle = (
    values: HeldValues<doom.NodeId>,
    part: "light" | "straighten",
    value: number,
    { same, apply }: { readonly same: boolean; readonly apply: PhotoChange },
  ) => {
    if (photo === undefined) return
    if (same) for (const job of desk.jobs()) if (job.node === photo.node && job.part === part) desk.cancel(job.id)
    void values.settle(photo.node, value, same ? Promise.resolve() : change(part, apply))
  }
  const waitOn = (values: HeldValues<doom.NodeId>) => (drop: () => void) =>
    holdUndo(client, () => {
      drop()
      if (node !== undefined) values.drop(node)
    })
  const lightSaved = lightShare(recipe)
  const setLight = (share: number) =>
    settle(lights, "light", share, { same: share === lightSaved && recipe.look === undefined, apply: withLight(share) })
  const turnSaved = recipe.straighten ?? 0
  const turnHeld = node === undefined ? null : turns.shown(node)
  const setTurn = (degrees: number) =>
    settle(turns, "straighten", degrees, { same: degrees === turnSaved, apply: withTurn(degrees) })

  const jobs = desk.jobs()
  const cutting = jobs.some((job) => job.node === node && job.part === "cutOut")
  const filling = jobs.some((job) => job.node === node && job.part === "erase")
  const lighting = jobs.some((job) => job.node === node && job.part === "light")
  const edited = Object.keys(recipe).length > 0

  const { comparing, setComparing } = useComparing({
    client,
    view,
    photo,
    original: known?.original,
    shadow: photo === undefined ? undefined : shadowUnder(view, photo.node),
    load,
  })
  const lit = tool === "light" ? photo : (photoOn(view, lights.saving().slice(0, 1)) ?? photo)
  const litKnown = desk.known(lit?.asset)
  const lightOnly = litKnown !== undefined && !lightByHand(litKnown.recipe)
  useLightPreview({
    client,
    view,
    photo: lit,
    desk,
    base: litKnown,
    share: lit !== undefined && lightOnly && !comparing ? lights.shown(lit.node) : null,
    warm: tool === "light" && lightOnly && !lighting,
  })
  const turnBase = useTurnPreview({
    client,
    photo,
    desk,
    assetUrl: host.assetUrl,
    degrees: turnHeld,
    open: tool === "crop",
  })

  const press = (what: PhotoTool | "cutOut" | "original") => {
    if (photo === undefined) return
    if (what === "cutOut") {
      if (cutting) return tellPhoto(photoCopy.waitForCut)
      if (recipe.cutOut === undefined) void change("cutOut", withCut)
      else void change("cutOut", without("cutOut"), photoCopy.removed)
      return
    }
    if (what === "original") return void change("original", () => ({}))
    if (what === "erase" && (recipe.cutOut !== undefined || cutting))
      return tellPhoto(cutting ? photoCopy.waitForCut : photoCopy.cutFirst)
    if (what === "erase" && known === undefined) return tellPhoto(photoCopy.reading)
    open(what)
    if (what === "light" && known !== undefined && recipe.light === undefined && recipe.look === undefined)
      setLight(100)
  }

  const shownUrl = photo === undefined ? undefined : host.assetUrl(photo.asset)
  const natural = useNatural(tool === "erase" || (tool === "crop" && phone) ? shownUrl : undefined)

  const erase = async () => {
    if (photo === undefined || natural === null || strokes.length === 0 || filling) return
    if (known === undefined) return tellPhoto(photoCopy.reading)
    if ((recipe.erase?.length ?? 0) + strokes.length > marksMost) return tellPhoto(photoCopy.tooManyMarks)
    const whole = { width: 1, height: natural.height / natural.width }
    const marks = strokes.map(({ width, points }) =>
      markOf(
        { width, points: points.map(({ x, y }) => ({ x, y: y * whole.height })) },
        whole,
        natural,
        recipe.straighten ?? 0,
      ),
    )
    const end = await change("erase", withErased(marks))
    if (end === "done" || end === "same") draw(photo.node, () => noStrokes)
  }

  const leaving = useRef({ tool, close })
  useLayoutEffect(() => {
    leaving.current = { tool, close }
  })
  useEffect(() => {
    const leave = (event: KeyboardEvent) => {
      if (composing(event) || typing(event.target)) return
      const now = leaving.current
      if (now.tool === null || event.key !== "Escape") return
      if (document.querySelector('[role="menu"][data-open], [role="dialog"][data-open]') !== null) return
      event.preventDefault()
      event.stopPropagation()
      now.close()
    }
    window.addEventListener("keydown", leave, true)
    return () => window.removeEventListener("keydown", leave, true)
  }, [])

  const region = regionOf(slideBox.current)
  if (place === null || region === null) return null
  const scale = place.paper.width / doom.deckOf(view).size.w
  const boxOn = (id: doom.NodeId): Box | undefined => {
    const bounds = geometry.byId.get(id)?.bounds
    return bounds === undefined
      ? undefined
      : {
          left: place.paper.left + bounds.left * scale,
          top: place.paper.top + bounds.top * scale,
          width: (bounds.right - bounds.left) * scale,
          height: (bounds.bottom - bounds.top) * scale,
        }
  }
  const under = node === undefined ? undefined : boxOn(node)
  const surface =
    natural !== null && (tool === "erase" || (tool === "crop" && phone)) ? surfaceBox(place, natural, phone) : undefined
  const shared = { size, arriving: true } as const
  const bars =
    photo === undefined || under === undefined ? null : tool === "light" ? (
      <LightBar
        {...shared}
        share={lights.shown(photo.node) ?? lightSaved}
        onShare={(share) => lights.move(photo.node, share)}
        onRest={setLight}
        onWait={waitOn(lights)}
        onCompare={setComparing}
        onDone={close}
      />
    ) : tool === "look" ? (
      <LookBar
        {...shared}
        host={host}
        photo={photo}
        like={recipe.look?.like}
        onLike={(like: StoredPicture | null) =>
          void (like === null ? change("look", without("look"), photoCopy.removed) : change("look", withLook(like)))
        }
        onCompare={setComparing}
        onDone={close}
      />
    ) : tool === "crop" ? (
      <CropBar
        {...shared}
        label={names.crop}
        degrees={turnHeld ?? turnSaved}
        off={known === undefined}
        onDegrees={(degrees) => turns.move(photo.node, degrees)}
        onRest={setTurn}
        onWait={waitOn(turns)}
        onDone={close}
      />
    ) : tool === "erase" ? (
      <EraseBar
        {...shared}
        drawn={strokes.length > 0}
        filling={filling}
        brush={brush}
        onBrush={setBrush}
        onClear={() => draw(photo.node, () => noStrokes)}
        onErase={() => void erase()}
        onDone={close}
      />
    ) : (
      <MainBar
        {...shared}
        state={{
          cut: recipe.cutOut !== undefined,
          cutting,
          erased: recipe.erase !== undefined,
          lit: recipe.light !== undefined,
          matched: recipe.look !== undefined,
          turned: recipe.straighten !== undefined,
          edited,
          straightenOnly: phone,
        }}
        onPress={press}
        onCompare={setComparing}
      />
    )

  const content = (
    <div
      ref={root}
      data-photo-tools=""
      data-keeps-selection=""
      className="pointer-events-none absolute inset-0 z-10 overflow-clip text-[length:var(--type-dense)] text-foreground"
      onKeyDown={(event) => {
        if (composing(event)) return
        if (event.key === " " || event.key === "Enter") event.stopPropagation()
      }}
    >
      {jobs
        .filter((job) => job.part === "cutOut" && !(job.node === node && surface !== undefined))
        .map((job) => (
          <WaitingPhoto key={job.id} host={host} node={job.node} scale={scale} place={place.paper} />
        ))}
      {surface === undefined || photo === undefined || shownUrl === undefined || natural === null ? null : (
        <PhotoSurface box={surface} from={under ?? surface} onAway={close}>
          {tool === "erase" ? (
            <>
              <StillPhoto url={shownUrl} />
              <BrushLayer
                box={surface}
                strokes={strokes}
                onStrokes={(change) => draw(photo.node, change)}
                brush={brush}
                filling={filling}
                onErase={() => void erase()}
                onSay={say}
              />
            </>
          ) : turnHeld !== null && turnBase !== null ? (
            <StillPhoto url={turnBase.url} turn={turnHeld} growth={turnedGrowth(turnBase.natural, turnHeld)} />
          ) : (
            <StillPhoto url={shownUrl} />
          )}
        </PhotoSurface>
      )}
      {chippedJobs(jobs).map((job) => {
        const box = job.node === node && surface !== undefined ? surface : boxOn(job.node)
        return box === undefined ? null : (
          <PhotoChip
            key={job.id}
            job={job}
            photo={box}
            finger={size !== "pointer"}
            onCancel={() => desk.cancel(job.id)}
          />
        )
      })}
      {comparing && under !== undefined ? <OriginalTag photo={under} /> : null}
      {bars === null ? null : phone ? (
        <div
          className={
            surface === undefined
              ? "absolute inset-x-2 flex flex-col gap-1.5"
              : "absolute inset-x-2 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col gap-1.5"
          }
          style={surface === undefined ? { top: place.foot + gap.edge / 2 } : undefined}
          key={`${node ?? ""} ${tool ?? ""}`}
        >
          {bars}
        </div>
      ) : (
        <PlacedBar
          key={`${node ?? ""} ${tool ?? ""}`}
          under={surface ?? under!}
          region={place.region}
          floor={surface === undefined ? place.floor : place.region.height}
          spacing={surface === undefined ? gap.plain : gap.open}
          hidden={host.quiet && surface === undefined}
        >
          {bars}
        </PlacedBar>
      )}
      <Announcer message={message} />
    </div>
  )
  return region.matches("[data-editor-canvas]") ? content : createPortal(content, region)
}

function WaitingPhoto({
  host,
  node,
  scale,
  place,
}: {
  readonly host: PhotoHost
  readonly node: doom.NodeId
  readonly scale: number
  readonly place: Box
}) {
  const placed = host.geometry.byId.get(node)
  if (placed === undefined) return null
  const { w, h } = placed.node.box
  const [a, b, c, d, e, f] = placed.matrix
  return (
    <div
      aria-hidden="true"
      data-photo-waiting=""
      className="photo-wait absolute origin-top-left"
      style={{
        left: place.left,
        top: place.top,
        width: w * scale,
        height: h * scale,
        borderRadius: placed.node.radius.map((radius) => `${String(radius * scale)}px`).join(" "),
        transform: `matrix(${[a, b, c, d, e * scale, f * scale].map(String).join(", ")})`,
      }}
    />
  )
}
