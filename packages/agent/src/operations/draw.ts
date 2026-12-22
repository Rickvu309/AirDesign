import * as doom from "@airdesign/doom"
import { placementRules, shape as shapeOf } from "@airdesign/taste"
import { doomRefused, refused } from "../answer.js"
import { handBackIfDrawn } from "../call-budget.js"
import { defineOperation, type OperationContext } from "../operation.js"
import { brushLayers, markLayers, pieces, segmentsOf } from "../vector-path.js"
import { shapeLayers } from "../vector-shape.js"
import { penDrawing } from "../vector-pen.js"
import { emptyTone, readTone, toneLayers } from "../vector-tone.js"
import { traceLayers } from "../vector-trace.js"
import { shapedLayers } from "../vector-ops.js"
import { compileSvg, relativeTo } from "../svg-layers.js"

type Fields = Record<string, unknown>
const object = (v: unknown): v is Fields => typeof v === "object" && v !== null && !Array.isArray(v)
const sides = ["x", "y", "w", "h"]
const looks = new Set(["name", "fill", "stroke", "strokeWidth", "dash", "opacity", "fillStroke"])

function invalid(at: OperationContext, field: string, note: string): never {
  return at.refuse(refused("field", { field, note }))
}

function placement(at: OperationContext, viewBox: unknown, box: unknown) {
  if (viewBox === undefined && box === undefined) return { x: 0, y: 0, scale: 1 }
  if (
    !Array.isArray(viewBox) ||
    viewBox.length !== 4 ||
    !viewBox.every(Number.isFinite) ||
    viewBox[2] <= 0 ||
    viewBox[3] <= 0
  )
    return invalid(
      at,
      "viewBox",
      "To fit the drawing, give viewBox as [x, y, width, height] with positive width and height.",
    )
  if (
    !object(box) ||
    Object.keys(box).some((key) => !sides.includes(key)) ||
    !sides.every((k) => Number.isFinite(box[k]))
  )
    return invalid(at, "box", "Give the destination box as {x, y, w, h}.")
  const { x, y, w, h } = box as Record<"x" | "y" | "w" | "h", number>
  if (w <= 0 || h <= 0) return invalid(at, "box", "Give the destination box a positive width and height.")
  const [left, top, width, height] = viewBox
  const scale = Math.min(w / width, h / height)
  return { x: x + (w - width * scale) / 2 - left * scale, y: y + (h - height * scale) / 2 - top * scale, scale }
}

async function inkLayers(at: OperationContext, field: string, item: unknown, scale: number) {
  if (!object(item)) return invalid(at, field, "Give a path with d, points, shape, marks or trace and its paint.")
  const { d, points, shape, marks, between, tone, trace, target, pen, seed, ...look } = item
  const extra = Object.keys(look).find((k) => !looks.has(k))
  if (extra)
    return invalid(at, field + "." + extra, "Give path paint and a name. The drawing determines each layer's box.")
  if (shape !== undefined) {
    const extra = Object.keys(item).find((k) => !["shape", "fill", "stroke", "name", "opacity"].includes(k))
    if (extra) return invalid(at, field + "." + extra, "Give a shape with fill, stroke, opacity and name only.")
    if (
      [look.fill, look.stroke].some((paint) => paint === "none" || (paint !== undefined && typeof paint !== "string"))
    )
      return invalid(at, field + ".fill", "Give fill and stroke as one color for the shape's ink.")
    if (look.opacity !== undefined && (typeof look.opacity !== "number" || !(look.opacity >= 0 && look.opacity <= 1)))
      return invalid(at, field + ".opacity", "Give opacity from 0 to 1.")
    const drawn = shapeOf(shape)
    if ("note" in drawn) return invalid(at, field + ".shape." + drawn.field, drawn.note)
    const layers = shapeLayers(drawn, look, scale)
    if (!layers) return invalid(at, field + ".shape", "Give the shape a visible size.")
    return { layers, look: {}, target: undefined }
  }
  if (
    trace !== undefined &&
    (marks !== undefined ||
      target !== undefined ||
      d !== undefined ||
      points !== undefined ||
      tone !== undefined ||
      Object.keys(look).some((k) => !["fill", "name"].includes(k)) ||
      typeof look.fill === "object")
  )
    return invalid(at, field + ".trace", "Use trace with just a name and a solid ink fill.")
  const brushes = Array.isArray(marks) && Array.isArray(marks[0])
  if (between !== undefined && !brushes)
    return invalid(at, field + ".between", "Use between with two or more pressure strokes in marks.")
  if (brushes && pen === undefined && Object.keys(look).some((k) => !["fill", "name", "opacity"].includes(k)))
    return invalid(at, field + ".marks", "Use fill to paint pressure strokes.")
  if (
    marks !== undefined &&
    (target !== undefined ||
      d !== undefined ||
      points !== undefined ||
      !Array.isArray(marks) ||
      !marks.length ||
      (!brushes && !marks.every((mark) => typeof mark === "string")))
  )
    return invalid(
      at,
      field + ".marks",
      "Give marks as independent SVG strings or pressure strokes, without d, points or target.",
    )
  if (
    (typeof d === "string" && d.length > doom.limits.row) ||
    (marks &&
      (marks.length > doom.limits.svgElements ||
        (!brushes && marks.reduce((total: number, mark: string) => total + mark.length, 0) > doom.limits.row))) ||
    (Array.isArray(points) && points.length > doom.limits.svgElements)
  )
    return at.refuse(refused("limit", { field, note: "Split this path into smaller sections." }))
  if (pen !== undefined || seed !== undefined) {
    const drawing = await penDrawing(item, look)
    if (typeof drawing === "string") return invalid(at, field + ".pen", drawing)
    return drawing
  }
  const curve = marks || trace !== undefined ? [] : segmentsOf(d, points)
  if (!marks && trace === undefined && !curve.length)
    return invalid(
      at,
      field,
      "Give either complete SVG path commands starting with M or at least two [x,y] or [x,y,width] points. Use nonnegative widths throughout.",
    )
  const pattern = readTone(tone)
  if (
    tone !== undefined &&
    (!pattern ||
      typeof d !== "string" ||
      target !== undefined ||
      Object.keys(look).some((k) => !["fill", "name", "opacity"].includes(k)))
  )
    return invalid(
      at,
      field + ".tone",
      "Use a closed d and fill. For focus and effects give center, radius, count and width. For screens keep widths below pitch. See manga-ink.",
    )
  const open = marks
    ? !brushes && !marks.every((mark: string) => /[zZ]\s*$/.test(mark))
    : curve.at(-1)?.kind !== "close"
  if (target === undefined && look.fill === undefined && look.stroke === undefined) {
    if (open && !pattern && trace === undefined) look.stroke = "text"
    else look.fill = "text"
  }
  if (
    target === undefined &&
    (look.fill === undefined || look.fill === "none") &&
    (look.stroke === undefined || look.stroke === "none")
  )
    return invalid(at, field, "Give the path a fill or stroke.")
  if (look.stroke !== undefined && look.stroke !== "none" && look.strokeWidth === undefined && target === undefined)
    look.strokeWidth = 2
  if (typeof look.strokeWidth === "number") look.strokeWidth *= scale

  if (trace !== undefined) {
    const layers = await traceLayers(at, trace)
    if (typeof layers === "string") return invalid(at, field + ".trace", layers)
    return { layers, look, target }
  }
  if (pattern) {
    const layers = await toneLayers(curve, pattern)
    if (!layers)
      return invalid(
        at,
        field + ".tone",
        "Close each contour with Z. Simplify the outline, increase pitch or reduce the ray count to stay within 10000 marks.",
      )
    if (!layers.length) return invalid(at, field + ".tone", emptyTone(curve, pattern))
    return { layers, look, target }
  }
  if (marks) {
    const layers = brushes ? await brushLayers(marks, between) : markLayers(marks)
    if (!layers)
      return invalid(
        at,
        field + ".marks",
        "Give visible [x,y,width] strokes. For between, use a nonnegative integer and give at least two guides. Keep the total within 10000 points after blending.",
      )
    if (!layers.length)
      return invalid(at, field + ".marks", "Each mark must be a complete visible SVG path that fits one layer.")
    return { layers, look, target }
  }
  const layers = pieces(
    curve,
    target === undefined && (look.fill === undefined || look.fill === "none") && look.stroke !== undefined,
    target === undefined && !object(look.fill) && !object(look.stroke),
  )
  if (!layers.length)
    return invalid(
      at,
      field,
      "Use marks for independent SVG paths. Split large fills or redraws into visible shapes that fit " +
        String(doom.pathLimit) +
        " normalized characters each.",
    )
  return { layers, look, target }
}

function svgBox(at: OperationContext, box: unknown) {
  if (box === undefined) return undefined
  if (
    !object(box) ||
    Object.keys(box).some((key) => !sides.includes(key)) ||
    !sides.every((k) => Number.isFinite(box[k])) ||
    !((box.w as number) > 0 && (box.h as number) > 0)
  )
    return invalid(at, "box", "Give the destination box as {x, y, w, h} with a positive width and height.")
  return box as Record<"x" | "y" | "w" | "h", number>
}

const counted = (layer: doom.TreeNode): number =>
  1 + (layer.children ?? []).reduce((total, child) => total + counted(child), 0)

async function svgDrawing(at: OperationContext, fields: Readonly<Record<string, unknown>>) {
  const { parent, svg, box, name, paths, viewBox } = fields
  const into = at.node(parent, "parent").id
  if (paths !== undefined || viewBox !== undefined)
    return invalid(at, "svg", "Give either svg or paths. The SVG's own viewBox places it in box.")
  if (typeof svg !== "string" || svg.trim() === "") return invalid(at, "svg", "Give the SVG document as a string.")
  if (name !== undefined && (typeof name !== "string" || !name.trim() || name.length > doom.limits.name))
    return invalid(at, "name", "Give the drawing a short name.")
  const compiled = compileSvg(svg, svgBox(at, box), name)
  if (typeof compiled === "string") return invalid(at, "svg", compiled)
  const piece = relativeTo(compiled.piece, { x: 0, y: 0 })
  if (counted(piece) > doom.limits.elements)
    return at.refuse(refused("limit", { field: "svg", note: "Split this SVG into fewer elements." }))
  const [id, ...layers] = await at.step({ op: "paste", parent: into, piece })
  at.named(name, [id!])
  const skipped = compiled.skipped.slice(0, 12)
  if (skipped.length > 0)
    at.swapped([
      `draw left out or changed ${String(compiled.skipped.length)} SVG feature${compiled.skipped.length === 1 ? "" : "s"}: ${skipped.map((s) => (s.at === "" ? s.note : `${s.at}: ${s.note}`)).join(" ")}`,
    ])
  return { id, layers, ...(skipped.length === 0 ? {} : { skipped }) }
}

const pictured = (fill: unknown): boolean =>
  Array.isArray(fill) ? fill.some(pictured) : typeof fill === "object" && fill !== null && "image" in fill

export const draw = defineOperation({
  name: "draw",
  fields: ["parent", "paths", "svg", "viewBox", "box", "name"],
  writes: true,
  example:
    'draw({ parent: slide, paths: [{ d: "M100 250Q200 100 300 250Z", fill: "accent1" }, { points: [[100,250,0],[200,175,12],[300,250,0]], fill: "text" }] })',
  run: async (at, fields) => {
    if (fields.svg !== undefined) return svgDrawing(at, fields)
    const { parent, paths, viewBox, box, name } = fields
    const container = at.node(parent, "parent")
    const into = container.id
    const { x, y, scale } = placement(at, viewBox, box)
    if (!Array.isArray(paths) || !paths.length || paths.length > doom.limits.elements)
      return invalid(at, "paths", "Give a nonempty list of paths in paint order, back to front.")
    if (name !== undefined && (typeof name !== "string" || !name.trim() || name.length > doom.limits.name))
      return invalid(at, "name", "Give the drawing a short name.")
    const { theme, size, values } = doom.deckOf(at.view)
    const defaults = placementRules.defaults(theme, size, values)
    const children: { name?: string; props: Partial<doom.Props> & { box: doom.Box } }[] = []

    for (const [i, item] of paths.entries()) {
      await handBackIfDrawn()
      const field = "paths[" + String(i) + "]"
      const { layers, look, target } = await shapedLayers(at, field, item, scale, inkLayers)
      if (children.length + layers.length >= doom.limits.elements)
        return at.refuse(refused("limit", { field, note: "Split this drawing into fewer layers." }))
      const existing = target === undefined ? undefined : at.node(target, "target")
      if (
        existing &&
        (paths.length !== 1 ||
          name !== undefined ||
          existing.type !== "shape" ||
          existing.geometry?.kind !== "path" ||
          container.type !== "frame" ||
          doom.parentOf(existing)?.id !== into)
      )
        return invalid(
          at,
          field + ".target",
          "Redraw one path at a time using the space returned by draw. Set its name on the path.",
        )

      for (const part of layers) {
        await handBackIfDrawn()
        const b = part.box
        const path = {
          ...look,
          ...("paint" in part && object(part.paint) ? part.paint : {}),
          d: part.d,
          box: { x: x + b.x * scale, y: y + b.y * scale, w: b.w * scale, h: b.h * scale },
        }
        if (pictured((path as { readonly fill?: unknown }).fill))
          return invalid(at, field, "Use a solid color or gradient to fill a path.")
        if (existing) {
          if (path.box.x < -1e-8 || path.box.y < -1e-8)
            return invalid(
              at,
              field + ".target",
              "This path extends above or left of its frame. Redraw the whole drawing to include it.",
            )
          await at.edit({ op: "update", target: existing.id, ...path })
          return { id: existing.id, paths: [existing.id] }
        }
        const read = doom.readIntent({ op: "insert", kind: "path", parent: into, ...path })
        if ("refused" in read) return at.refuse(doomRefused(read, { field: field + "." + (read.field ?? "d") }))
        if (read.op !== "insert" || read.kind !== "path")
          return invalid(at, field, "Use a solid color or gradient to fill a path.")
        const { name: label, ...props } = doom.surfaceOf(read, defaults, {}, "center")
        children.push({
          ...(label === undefined ? {} : { name: label }),
          props: {
            ...props,
            box: { ...path.box, rotation: 0, flipH: false, flipV: false },
            geometry: {
              kind: "path",
              d: part.d,
              ...(read.fillStroke === undefined ? {} : { fillStroke: read.fillStroke }),
            },
          },
        })
      }
    }
    const boxes = children.map((c) => c.props.box)
    const left = Math.min(...boxes.map((b) => b.x)),
      top = Math.min(...boxes.map((b) => b.y))
    const w = Math.max(...boxes.map((b) => b.x + b.w)) - left,
      h = Math.max(...boxes.map((b) => b.y + b.h)) - top
    const piece: doom.TreeNode = {
      type: "frame",
      name: name ?? "Drawing",
      props: {
        sizing: { w: "hug", h: "hug" },
        box: { x: left, y: top, w, h, rotation: 0, flipH: false, flipV: false },
      },
      children: children.map(({ props, ...label }) => ({
        type: "shape",
        ...label,
        props: { ...props, box: { ...props.box, x: props.box.x - left, y: props.box.y - top } },
      })),
    }
    const [id, ...ids] = await at.step({ op: "paste", parent: into, piece })
    at.named(name, [id!])
    const width = w || scale
    const height = h || scale
    const space = {
      parent: id,
      viewBox: [(left - x) / scale, (top - y) / scale, width / scale, height / scale],
      box: { x: 0, y: 0, w: width, h: height },
    }
    return { id, paths: ids, space }
  },
})
