import type { StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { useMemo } from "react"
import { Button } from "@/components/ui/button"
import { photoCopy, turnWords } from "@/copy/photo-copy"
import { cn } from "@/lib/class-names"
import { lightMost, turnMost } from "./photo-changes"
import type { PhotoHost } from "./photo-host"
import { deckPhotos, type PhotoOn } from "./photo-on"
import { Bar, BarRule, type BarSize, CompareButton, DoneButton, ToolButton } from "./photo-parts"
import { PhotoSlider, TurnDial } from "./photo-slider"
import { useStillPhotos } from "./still-photo"
import type { HeldUndo } from "../deck-session/index"

export type PhotoTool = "erase" | "light" | "look" | "crop"

export const lightWords = (share: number) => (Math.round(share) === 100 ? photoCopy.auto : photoCopy.percent(share))

type Shared = { readonly size: BarSize; readonly arriving: boolean }

export function MainBar({
  size,
  arriving,
  state,
  onPress,
  onCompare,
}: Shared & {
  readonly state: {
    readonly cut: boolean
    readonly cutting: boolean
    readonly erased: boolean
    readonly lit: boolean
    readonly matched: boolean
    readonly turned: boolean
    readonly edited: boolean
    readonly straightenOnly: boolean
  }
  readonly onPress: (what: PhotoTool | "cutOut" | "original") => void
  readonly onCompare: (on: boolean) => void
}) {
  const phone = size === "phone"
  const tall = phone
  const { cut, cutting, erased, lit, matched, turned, edited, straightenOnly } = state
  const undoing = edited ? (
    <>
      <CompareButton size={size} onCompare={onCompare} words={phone} />
      <ToolButton
        icon="original"
        label={phone ? photoCopy.originalShort : photoCopy.original}
        bare={!phone}
        size={size}
        onClick={() => onPress("original")}
      />
    </>
  ) : null
  return (
    <>
      {phone && edited ? (
        <div className="photo-bar-in pointer-events-auto mx-auto flex w-max items-center gap-1 rounded-xl bg-white px-1.5 py-0.5 shadow-[0px_0px_0px_1px_var(--field-edge),0px_4px_12px_var(--black-6)] select-none">
          {undoing}
        </div>
      ) : null}
      <Bar label={photoCopy.bar} size={size} arriving={arriving}>
        <ToolButton
          icon="cutOut"
          label={photoCopy.cutOut}
          size={size}
          tall={tall}
          on={cut}
          off={cutting}
          onClick={() => onPress("cutOut")}
        />
        <ToolButton
          icon="erase"
          label={photoCopy.erase}
          size={size}
          tall={tall}
          on={erased}
          off={cut || cutting}
          onClick={() => onPress("erase")}
        />
        <ToolButton
          icon="light"
          label={photoCopy.light}
          size={size}
          tall={tall}
          on={lit}
          onClick={() => onPress("light")}
        />
        <ToolButton
          icon="look"
          label={photoCopy.look}
          size={size}
          tall={tall}
          on={matched}
          onClick={() => onPress("look")}
        />
        <ToolButton
          icon="straighten"
          label={straightenOnly ? photoCopy.straighten : photoCopy.crop}
          size={size}
          tall={tall}
          on={turned}
          onClick={() => onPress("crop")}
        />
        {!phone && edited ? (
          <>
            <BarRule />
            {undoing}
          </>
        ) : null}
      </Bar>
    </>
  )
}

const value = "shrink-0 pr-1.5 text-right text-[length:var(--type-dense)] font-medium tabular-nums"

export function LightBar({
  size,
  arriving,
  share,
  onShare,
  onRest,
  onWait,
  onCompare,
  onDone,
}: Shared & {
  readonly share: number
  readonly onShare: (share: number) => void
  readonly onRest: (share: number) => void
  readonly onWait: (drop: () => void) => HeldUndo
  readonly onCompare: (on: boolean) => void
  readonly onDone: () => void
}) {
  const phone = size === "phone"
  const track = (
    <span className={phone ? "order-first flex w-full items-center" : "flex items-center"}>
      <PhotoSlider
        label={photoCopy.light}
        words={lightWords(share)}
        value={share}
        min={0}
        max={lightMost}
        mark={100}
        size={size}
        onChange={onShare}
        onRest={onRest}
        onWait={onWait}
      />
      <span className={cn(value, "w-14")}>{lightWords(share)}</span>
    </span>
  )
  return (
    <Bar label={photoCopy.light} size={size} arriving={arriving} wrap>
      <span className={phone ? "flex-1 pl-2 font-medium" : "pr-1 pl-2.5 text-[length:var(--type-dense)] font-medium"}>
        {photoCopy.light}
      </span>
      {track}
      {phone ? null : <BarRule />}
      <CompareButton size={size} onCompare={onCompare} />
      <DoneButton size={size} onClick={onDone} />
    </Bar>
  )
}

function LookChoice({
  host,
  photo,
  at,
  picked,
  onPick,
}: {
  readonly host: PhotoHost
  readonly photo: PhotoOn
  readonly at: number
  readonly picked: boolean
  readonly onPick: () => void
}) {
  const url = host.assetUrl(photo.asset)
  if (url === undefined) return null
  const name = doom.propOf(host.view.nodes.get(photo.node), "name") ?? photoCopy.photoName(at + 1)
  return (
    <Button
      type="button"
      variant="photo-choice"
      size="photo-choice"
      aria-label={photoCopy.lookOf(name)}
      title={name}
      aria-pressed={picked}
      onClick={onPick}
    >
      <img src={url} alt="" draggable={false} className="size-full object-cover" />
    </Button>
  )
}

export function LookBar({
  size,
  arriving,
  host,
  photo,
  like,
  onLike,
  onCompare,
  onDone,
}: Shared & {
  readonly host: PhotoHost
  readonly photo: PhotoOn
  readonly like: StoredPicture | undefined
  readonly onLike: (like: StoredPicture | null) => void
  readonly onCompare: (on: boolean) => void
  readonly onDone: () => void
}) {
  const phone = size === "phone"
  const pictures = useMemo(
    () => deckPhotos(host.view).filter(({ asset, node }) => asset !== photo.asset && node !== photo.node),
    [host.view, photo.asset, photo.node],
  )
  const still = useStillPhotos(host.client.deck, pictures)
  const others = pictures.filter(({ node }) => still.get(node) === true)
  const none = pictures.every(({ node }) => still.get(node) === false)
  return (
    <Bar label={photoCopy.look} size={size} arriving={arriving} wrap>
      <span className={phone ? "flex-1 pl-2 font-medium" : "pr-1 pl-2.5 text-[length:var(--type-dense)] font-medium"}>
        {photoCopy.look}
      </span>
      {none ? (
        <span
          className={
            phone
              ? "order-first w-full px-2 py-2 whitespace-normal text-quiet"
              : "px-2 text-[length:var(--type-dense)] text-quiet"
          }
        >
          {photoCopy.lookEmpty}
        </span>
      ) : (
        <div
          role="group"
          aria-label={photoCopy.look}
          className={
            phone
              ? "order-first flex w-full gap-2 overflow-x-auto p-1 [scrollbar-width:none]"
              : "flex max-w-80 gap-2 overflow-x-auto p-1 [scrollbar-width:none]"
          }
        >
          {others.map((other, at) => (
            <LookChoice
              key={other.asset}
              host={host}
              photo={other}
              at={at}
              picked={other.asset === like}
              onPick={() => onLike(other.asset === like ? null : other.asset)}
            />
          ))}
        </div>
      )}
      {phone ? null : <BarRule />}
      <CompareButton size={size} onCompare={onCompare} />
      <DoneButton size={size} onClick={onDone} />
    </Bar>
  )
}

export function CropBar({
  size,
  arriving,
  label,
  degrees,
  off,
  onDegrees,
  onRest,
  onWait,
  onDone,
}: Shared & {
  readonly label: string
  readonly degrees: number
  readonly off: boolean
  readonly onDegrees: (degrees: number) => void
  readonly onRest: (degrees: number) => void
  readonly onWait: (drop: () => void) => HeldUndo
  readonly onDone: () => void
}) {
  const phone = size === "phone"
  return (
    <Bar label={label} size={size} arriving={arriving} wrap>
      <span className={phone ? "order-first flex w-full items-center" : "flex items-center"}>
        <TurnDial
          label={photoCopy.straighten}
          words={turnWords(degrees)}
          value={degrees}
          most={turnMost}
          size={size}
          off={off}
          onChange={onDegrees}
          onRest={onRest}
          onWait={onWait}
        />
        <span className={cn(value, "w-12")}>{turnWords(degrees)}</span>
      </span>
      {phone ? null : <BarRule />}
      <ToolButton label={photoCopy.reset} size={size} off={degrees === 0} onClick={() => onRest(0)} />
      {phone ? <span className="flex-1" /> : null}
      <DoneButton size={size} onClick={onDone} />
    </Bar>
  )
}

export function EraseBar({
  size,
  arriving,
  drawn,
  filling,
  brush,
  onBrush,
  onClear,
  onErase,
  onDone,
}: Shared & {
  readonly drawn: boolean
  readonly filling: boolean
  readonly brush: number
  readonly onBrush: (brush: number) => void
  readonly onClear: () => void
  readonly onErase: () => void
  readonly onDone: () => void
}) {
  const phone = size === "phone"
  return (
    <Bar label={photoCopy.erase} size={size} arriving={arriving} wrap>
      <span className={phone ? "order-first flex w-full items-center" : "flex items-center"}>
        <span className="shrink-0 pl-2.5 text-[length:var(--type-dense)] text-quiet">{photoCopy.brushSize}</span>
        <PhotoSlider
          label={photoCopy.brushSize}
          words={`${String(brush)}`}
          value={brush}
          min={brushSizes.least}
          max={brushSizes.most}
          size={size}
          narrow
          onChange={onBrush}
          onRest={onBrush}
        />
      </span>
      {phone ? null : <BarRule />}
      {drawn && !filling ? (
        <ToolButton label={photoCopy.clear} size={size} onClick={onClear} />
      ) : (
        <span className="px-2.5 text-[length:var(--type-dense)] text-quiet">
          {filling ? photoCopy.filling : photoCopy.brushHint}
        </span>
      )}
      {phone ? <span className="flex-1" /> : null}
      <DoneButton size={size} label={photoCopy.erase} off={!drawn || filling} onClick={onErase} />
      <ToolButton label={photoCopy.done} size={size} onClick={onDone} />
    </Bar>
  )
}

export const brushSizes = { least: 8, most: 88, pointer: 30, finger: 34 } as const
