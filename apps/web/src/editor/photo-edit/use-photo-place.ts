import { useLayoutEffect, useState } from "react"

export type Box = { readonly left: number; readonly top: number; readonly width: number; readonly height: number }
export type PhotoPlace = { readonly region: Box; readonly paper: Box; readonly floor: number; readonly foot: number }

const regions = "[data-editor-canvas], [data-mobile-deck], [data-editor-frame]"

export const regionOf = (paper: HTMLElement | null) => paper?.closest<HTMLElement>(regions) ?? null

const boxOf = (rect: DOMRect): Box => ({ left: rect.left, top: rect.top, width: rect.width, height: rect.height })
const same = (a: Box, b: Box) => a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height

function placeIn(region: HTMLElement, paper: HTMLElement): PhotoPlace {
  const room = boxOf(region.getBoundingClientRect())
  const shown = boxOf(paper.getBoundingClientRect())
  const foot = region.querySelector("div[data-canvas-overlay]")?.getBoundingClientRect()
  const stage = region.querySelector("[data-phone-slide]")?.getBoundingClientRect()
  return {
    region: room,
    paper: { ...shown, left: shown.left - room.left, top: shown.top - room.top },
    foot: stage === undefined ? 0 : stage.bottom - room.top,
    floor: foot === undefined || foot.height === 0 ? room.height : foot.top - room.top,
  }
}

export function usePhotoPlace(slideBox: { readonly current: HTMLElement | null }, slide: string): PhotoPlace | null {
  const [place, setPlace] = useState<PhotoPlace | null>(null)
  useLayoutEffect(() => {
    const paper = slideBox.current
    const region = regionOf(paper)
    if (paper === null || region === null) return
    let frame = 0
    const measure = () => {
      frame = 0
      const next = placeIn(region, paper)
      setPlace((held) =>
        held !== null &&
        held.floor === next.floor &&
        held.foot === next.foot &&
        same(held.region, next.region) &&
        same(held.paper, next.paper)
          ? held
          : next,
      )
    }
    const soon = () => {
      if (frame === 0) frame = requestAnimationFrame(measure)
    }
    measure()
    const sizes = new ResizeObserver(soon)
    sizes.observe(region)
    sizes.observe(paper)
    const styles = new MutationObserver(soon)
    for (let at: HTMLElement | null = paper; at !== null && at !== region; at = at.parentElement)
      styles.observe(at, { attributes: true, attributeFilter: ["style"] })
    region.addEventListener("scroll", soon, true)
    window.addEventListener("resize", soon)
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      styles.disconnect()
      region.removeEventListener("scroll", soon, true)
      window.removeEventListener("resize", soon)
    }
  }, [slideBox, slide])
  return place
}
