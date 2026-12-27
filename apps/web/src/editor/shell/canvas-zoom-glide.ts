import type { Point } from "@/editing/slide-geometry"
import type { ZoomAnchor } from "./canvas-anchor"

export type GlideAbout = { readonly clientX: number; readonly clientY: number }

export type GlideState = {
  readonly baseScale: number
  readonly stageLeft: number
  readonly stageTop: number
  readonly baseBoxLeft: number
  readonly baseBoxTop: number
  readonly scale: number
  readonly tx: number
  readonly ty: number
  readonly anchor: ZoomAnchor
}

export function startGlide(
  baseScale: number,
  stage: { readonly left: number; readonly top: number; readonly width: number; readonly height: number },
  box: { readonly left: number; readonly top: number },
): GlideState {
  const cx = stage.width / 2
  const cy = stage.height / 2
  return {
    baseScale,
    stageLeft: stage.left,
    stageTop: stage.top,
    baseBoxLeft: box.left,
    baseBoxTop: box.top,
    scale: baseScale,
    tx: 0,
    ty: 0,
    anchor: {
      point: { x: (stage.left + cx - box.left) / baseScale, y: (stage.top + cy - box.top) / baseScale },
      at: { x: cx, y: cy },
    },
  }
}

export function stepGlide(held: GlideState, nextScale: number, about: GlideAbout): GlideState {
  const px = (about.clientX - (held.baseBoxLeft + held.tx)) / held.scale
  const py = (about.clientY - (held.baseBoxTop + held.ty)) / held.scale
  const tx = about.clientX - held.baseBoxLeft - px * nextScale
  const ty = about.clientY - held.baseBoxTop - py * nextScale
  return {
    ...held,
    scale: nextScale,
    tx,
    ty,
    anchor: {
      point: { x: px, y: py },
      at: { x: about.clientX - held.stageLeft, y: about.clientY - held.stageTop },
    },
  }
}

export function panGlide(held: GlideState, delta: Point): GlideState {
  return {
    ...held,
    tx: held.tx + delta.x,
    ty: held.ty + delta.y,
    anchor: {
      point: held.anchor.point,
      at: { x: held.anchor.at.x + delta.x, y: held.anchor.at.y + delta.y },
    },
  }
}

function writeZoomPercent(percent: number): void {
  const root = document.querySelector("[data-zoom-readout]")
  if (root === null) return
  const next = `${String(percent)}%`
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  while (node !== null) {
    if (node.textContent?.endsWith("%") === true) {
      if (node.textContent !== next) node.textContent = next
      return
    }
    node = walker.nextNode()
  }
}

export function paintGlide(paper: HTMLElement, state: GlideState): void {
  const wrapper = paper.parentElement
  if (wrapper !== null) {
    const ratio = state.scale / state.baseScale
    wrapper.style.willChange = "transform"
    wrapper.style.transformOrigin = "0 0"
    wrapper.style.transform = `translate3d(${String(state.tx)}px, ${String(state.ty)}px, 0) scale(${String(ratio)})`
  }
  const overlay = paper.querySelector<SVGElement>("svg[data-canvas-overlay]")
  if (overlay !== null) overlay.style.setProperty("--shown-scale", String(state.scale))
  writeZoomPercent(Math.round(state.scale * 100))
}

export function clearGlidePaint(paper: HTMLElement | null): void {
  if (paper === null) return
  const wrapper = paper.parentElement
  if (wrapper !== null) {
    wrapper.style.transform = ""
    wrapper.style.transformOrigin = ""
    wrapper.style.willChange = ""
  }
  const overlay = paper.querySelector<SVGElement>("svg[data-canvas-overlay]")
  if (overlay !== null) overlay.style.removeProperty("--shown-scale")
}
