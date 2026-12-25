import type { StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import type { PhotoClient } from "./photo-host"
import { imageOn, type PhotoOn } from "./photo-on"
import { photoShown } from "./photo-shown"

const passage = 480

export const lessMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true

type Sheet = { readonly asset: string; readonly opacity?: number }

export function sheetWrites(
  view: doom.Doom,
  { node, at, paint }: PhotoOn,
  sheets: readonly Sheet[],
): readonly doom.Write[] {
  const fills = doom.propOf(view.nodes.get(node), "fills") ?? []
  const laid = sheets.map(({ asset, opacity = 1 }): doom.Paint => {
    const mixed = (paint.opacity ?? 1) * opacity
    return mixed === 1 ? { ...paint, asset } : { ...paint, asset, opacity: mixed }
  })
  return [{ node, prop: "fills", value: fills.flatMap((fill, index) => (index === at ? laid : [fill])) }]
}

const easeOut = (share: number) => 1 - (1 - share) ** 2

let latest = 0

export function passOver(client: PhotoClient, node: doom.NodeId, from: StoredPicture, to: StoredPicture): void {
  const shown = photoShown(client)
  const start = imageOn(client.view(), node)
  if (start === undefined || lessMotion() || shown.get().writes.length > 0 || shown.get().turn !== null) return
  const mine = ++latest
  const sheets = (opacity: number) => [{ asset: to }, { asset: from, opacity }]
  shown.set({ passing: sheetWrites(client.view(), start, sheets(1)) })
  let began: number | undefined
  const step = (time: number) => {
    if (mine !== latest) return
    began ??= time
    const share = Math.min(1, (time - began) / passage)
    const view = client.view()
    const photo = imageOn(view, node)
    if (share === 1 || photo?.asset !== to) {
      shown.set({ passing: [] })
      return
    }
    shown.set({ passing: sheetWrites(view, photo, sheets(1 - easeOut(share))) })
    requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
