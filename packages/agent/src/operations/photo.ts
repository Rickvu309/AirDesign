import {
  photoForms,
  type PhotoRecipe,
  readPhotoRecipe,
  readStoredPicture,
  type StoredPicture,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { refused, told } from "../answer.js"
import type { PhotoEdited, PhotoRefusal, PhotoShade } from "../deck-host.js"
import { defineOperation, type OperationContext } from "../operation.js"
import { groundUnder, isShadow, photoLayer, shadowBox, shadowName, shownImage } from "../photo-layer.js"

const parts = ["straighten", "light", "look", "cutOut", "erase"] as const

type Part = (typeof parts)[number]
const served: readonly Part[] = ["cutOut", "erase"]
type Asked = Readonly<Partial<Record<Part, unknown>>>

const forms: Record<Part | "shadow", string> = {
  ...photoForms,
  look: "The id of another picture layer, or its image hash. false drops it.",
  cutOut: `true, or ${photoForms.cutOut} false drops it.`,
  shadow:
    '"left", "right" or "above", the side the light comes from, or { light, strength } with strength 0.3 to 1.5. false removes it.',
}

const off = (value: unknown) => value === false || value === null || value === "none"

function likeOf(at: OperationContext, value: unknown): { readonly like: unknown } {
  if (readStoredPicture(value) !== undefined) return { like: value }
  const layer = photoLayer(at.view, at.node(value, "look"))
  const asset = layer === undefined ? undefined : shownImage(layer)?.asset
  return { like: asset ?? value }
}

function merged(at: OperationContext, before: PhotoRecipe, asked: Asked): PhotoRecipe {
  const next: Record<string, unknown> = { ...before }
  for (const part of parts) {
    const value = asked[part]
    if (value === undefined) continue
    if (off(value)) delete next[part]
    else if (part === "look") next.look = likeOf(at, value)
    else if (part === "cutOut" && value === true) next.cutOut = {}
    else if (part === "erase") next.erase = [...(before.erase ?? []), ...(Array.isArray(value) ? value : [value])]
    else next[part] = value
  }
  const read = readPhotoRecipe(next)
  if (read.ok) return read.recipe
  const field = read.field as Part | undefined
  return at.refuse(
    refused("field", {
      field: field ?? "photo",
      fault: "form",
      ...(field === undefined ? {} : { form: forms[field] }),
    }),
  )
}

function shadeOf(at: OperationContext, raw: unknown): Pick<PhotoShade, "side" | "strength"> {
  const asked = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : { light: raw }
  const { light = "left", strength = 1, ...more } = asked
  const side = light === true ? "left" : light
  const known = side === "left" || side === "right" || side === "above"
  if (known && typeof strength === "number" && strength >= 0.3 && strength <= 1.5 && Object.keys(more).length === 0)
    return { side, strength }
  return at.refuse(refused("field", { field: "shadow", fault: "form", form: forms.shadow }))
}

const mirrored = { left: "right", right: "left", above: "above" } as const

const stop = (at: OperationContext, field: string, { refusal, note }: PhotoRefusal): never =>
  at.refuse(told(false, { ok: false, refusal, field, note }))

function shadowOf(view: doom.Doom, picture: doom.Node): doom.Node | undefined {
  const siblings = doom.childrenOf(view, doom.parentOf(picture)!.id)
  const under = siblings[siblings.findIndex(({ id }) => id === picture.id) - 1]
  return under !== undefined && isShadow(under, picture) ? under : undefined
}

async function cast(
  at: OperationContext,
  picture: doom.Node,
  baked: Extract<PhotoEdited, { readonly ok: true }>,
  shade: Pick<PhotoShade, "side" | "strength">,
): Promise<string> {
  const parent = at.view.nodes.get(doom.parentOf(picture)!.id)!
  const box = doom.propOf(picture, "box")
  if (box === undefined || doom.isLaidOut(parent))
    return at.refuse(
      refused("field", {
        field: "shadow",
        note: "This picture sits in an automatic row, column or grid, where a shadow layer would take a place of its own. Move the picture out of it first.",
      }),
    )
  const [r, g, b] = groundUnder(at.view, picture)
  const made = await at.photo!.shadow(baked.asset, {
    side: box.flipH ? mirrored[shade.side] : shade.side,
    strength: shade.strength,
    ground: [r / 255, g / 255, b / 255],
  })
  if (!made.ok) return stop(at, "shadow", made)
  const { rotation, ...place } = shadowBox(shownImage(picture)!, box, baked, made.place)
  const flip = `${box.flipH ? "h" : ""}${box.flipV ? "v" : ""}`
  const [added] = await at.edit({
    op: "insert",
    kind: "picture",
    parent: parent.id,
    name: shadowName(picture),
    fill: { image: made.asset },
    fit: "fill",
    box: place,
    ...(rotation === 0 ? {} : { rotation }),
    ...(flip === "" ? {} : { flip }),
  })
  await at.edit({ op: "move", targets: [added], before: picture.id })
  return added!
}

const slideOnly = "photo edits a picture layer. This one shows no single picture."

function pictureOf(
  at: OperationContext,
  target: unknown,
): { readonly layer: doom.Node; readonly asset: StoredPicture } {
  const node = at.node(target, "target")
  const layer = photoLayer(at.view, node)
  const asset = layer === undefined ? undefined : shownImage(layer)?.asset
  if (layer === undefined || asset === undefined)
    return at.refuse(refused("field", { field: "target", node: node.id, note: slideOnly }))
  const stored = readStoredPicture(asset)
  return stored === undefined
    ? at.refuse(refused("field", { field: "target", node: node.id, note: "This picture is drawn, not a photo." }))
    : { layer, asset: stored }
}

export const photo = defineOperation({
  name: "photo",
  fields: ["target", ...parts, "shadow", "original"],
  writes: true,
  guide: "photo",
  example: `photo({ target: insert({ parent: slide, kind: "picture", name: "Mug", fill: { image: "brand:stripe.com" }, box: { x: 600, y: 300, w: 600, h: 400 } }), cutOut: true, light: "auto", shadow: "left" })`,
  run: async (at, { target, shadow, original, ...asked }) => {
    const { layer, asset } = pictureOf(at, target)
    if (at.photo === undefined)
      return at.refuse(refused("field", { field: "target", note: "This server does not edit photos." }))
    const given = parts.filter((part) => asked[part] !== undefined)
    const back = original === true
    if ((back && given.length > 0) || (!back && given.length === 0 && shadow === undefined))
      return at.refuse(
        refused("field", {
          field: back ? "original" : "target",
          note: `Give at least one of ${[...parts, "shadow"].join(", ")}, or original: true alone.`,
        }),
      )
    const shade = shadow === undefined || off(shadow) || back ? undefined : shadeOf(at, shadow)
    const before = (await at.photo.recipes([asset])).get(asset) ?? {}
    const recipe = back ? {} : merged(at, before, asked)
    const baked = await at.photo.bake(asset, recipe)
    if (!baked.ok) return stop(at, given.find((part) => served.includes(part)) ?? given[0] ?? "target", baked)
    const [wasCut, cut] = [before.cutOut !== undefined, recipe.cutOut !== undefined]
    if (baked.asset !== asset)
      await at.step({
        op: "repaint",
        target: layer.id,
        from: asset,
        to: baked.asset,
        ...(wasCut === cut ? {} : { card: wasCut }),
      })
    const old = shadowOf(at.view, layer)
    const reshaped = (["straighten", "cutOut", "erase"] as const).some(
      (part) => !doom.sameValue(before[part] ?? null, baked.recipe[part] ?? null),
    )
    const drop = old !== undefined && (back || (wasCut && !cut) || off(shadow) || shade !== undefined)
    if (drop) await at.edit({ op: "remove", targets: [old.id] })
    const under = shade === undefined ? undefined : await cast(at, layer, baked, shade)
    const notes = [
      ...(baked.same && Object.keys(recipe).length > 0
        ? ["Nothing to change was found, so the photo is the original."]
        : !doom.sameValue(baked.recipe, recipe)
          ? ["Nothing to change was found, so the photo is as it was."]
          : []),
      ...(old !== undefined && !drop && reshaped
        ? ["The shadow still has the old shape. Send shadow again to redraw it."]
        : []),
    ]
    return {
      id: layer.id,
      photo: baked.recipe,
      ...(under === undefined ? {} : { shadow: under }),
      ...(notes.length === 0 ? {} : { note: notes.join(" ") }),
    }
  },
})
