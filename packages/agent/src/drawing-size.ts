import * as doom from "@airdesign/doom"

import { plain } from "./film-marks.js"
import type { Fields } from "./film-photos.js"
import type { OperationContext } from "./operation.js"

const vectors: ReadonlySet<string> = new Set(["path", "ellipse", "rect", "line"])

function isDrawn(at: OperationContext, node: doom.Node): boolean {
  if (doom.propOf(node, "text") !== undefined || doom.propOf(node, "layout") !== undefined) return false
  if ((doom.propOf(node, "fills") ?? []).some(({ kind }) => kind === "image")) return false
  if (node.type === "shape") return vectors.has(doom.propOf(node, "geometry")?.kind ?? "rect")
  if (node.type !== "frame") return false
  const { w, h } = doom.propOf(node, "sizing") ?? {}
  return w === "hug" && h === "hug" && doom.childrenOf(at.view, node.id).every((each) => isDrawn(at, each))
}

function cutParts(at: OperationContext, node: doom.Node, box: doom.Box): readonly (readonly [doom.NodeId, doom.Box])[] {
  const given = (key: "layout" | "sizing" | "fills" | "strokes") => {
    const value = doom.propOf(node, key)
    return value !== undefined && !(Array.isArray(value) && value.length === 0)
  }
  if (node.type !== "frame" || doom.propOf(node, "clip") !== true) return []
  if (given("layout") || given("sizing") || given("fills") || given("strokes")) return []
  const parts = doom.childrenOf(at.view, node.id)
  if (!parts.every((each) => isDrawn(at, each))) return []
  const held = [...doom.descendantsOf(at.view, node.id)]
  if (!held.some((each) => doom.propOf(each, "geometry")?.kind === "path")) return []
  const boxes = parts.map((each) => [each.id, doom.propOf(each, "box")!] as const)
  const near = 0.5
  const cut = boxes.some(([, { x, y, w, h }]) => x < -near || y < -near || x + w > box.w + near || y + h > box.h + near)
  return cut ? boxes : []
}

const alike = 0.02

export function resizedParts(
  at: OperationContext,
  target: unknown,
  { box: asked }: Fields,
): readonly (readonly [doom.NodeId, Pick<doom.Box, "x" | "y" | "w" | "h">])[] {
  if (!plain(asked) || (asked.w ?? asked.h) === undefined) return []
  const node = at.node(target, "target")
  const box = doom.propOf(node, "box")
  if (box === undefined || box.w <= 0 || box.h <= 0) return []
  const { w = box.w, h = box.h } = asked
  if (typeof w !== "number" || typeof h !== "number" || w <= 0 || h <= 0) return []
  const [across, down] = [w / box.w, h / box.h]
  const parts = across === 1 && down === 1 ? [] : cutParts(at, node, box)
  if (parts.length === 0) return []
  const inProportion = Math.abs(across / down - 1) <= alike
  const said = inProportion
    ? `The parts of ${node.id} took its new size too.`
    : `The parts of ${node.id} kept their size, as in a window that opens. To make the whole drawing larger or smaller, change w and h by the same share.`
  at.noted(() => [said])
  return inProportion
    ? parts.map(([id, { x, y, w: wide, h: high }]) => [
        id,
        { x: x * across, y: y * down, w: wide * across, h: high * down },
      ])
    : []
}
