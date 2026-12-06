import * as doom from "@airdesign/doom"
import * as served from "@airdesign/fonts"
import type { LayoutFace, LayoutRequest } from "@airdesign/fonts"
import type { FontSource } from "./font-source.js"

const ownCode = { doom, served }

export async function bakeMeasure(
  fonts: Pick<FontSource, "family" | "file">,
  fold: doom.Doom,
  frame: doom.NodeId,
  stopped: () => boolean,
): Promise<doom.Measure | "fonts"> {
  return loadMeasure(fonts, fold, (measure) => doom.bakeLayout(fold, frame, measure), stopped)
}

export async function loadMeasure(
  fonts: Pick<FontSource, "family" | "file">,
  fold: doom.Doom,
  layout: (measure: doom.Measure) => void,
  stopped: () => boolean,
  {
    requireFonts = false,
    code = ownCode,
    ready = new Map<string, LayoutFace | null>(),
    painted = new Map<LayoutFace, doom.ResolvedFace>(),
  }: {
    readonly requireFonts?: boolean
    readonly code?: typeof ownCode
    readonly ready?: Map<string, LayoutFace | null>
    readonly painted?: Map<LayoutFace, doom.ResolvedFace>
  } = {},
): Promise<doom.Measure | "fonts"> {
  const { doom: core, served: fontsCode } = code
  const {
    exactFace,
    fontRevision,
    hanLanguage,
    loadFontLayout,
    pickServedFace,
    pinnedOpticalSize,
    servedFontName,
    servedLayout,
    weightRange,
  } = fontsCode
  const engine = await loadFontLayout()
  const { language } = core.deckOf(fold)
  const locale = language === undefined || language === "und" ? hanLanguage(core.deckTexts(fold)) : language
  const queued = new Map<string, LayoutRequest>()
  const pins = new Map<string, () => void>()
  let pending = false
  const measure = core.measureWithLayout((input) => {
    if (requireFonts) {
      const unknown = input.runs.find(({ font }) => servedFontName(font) === undefined)
      if (unknown !== undefined) throw new Error(`No served face for ${unknown.font}`)
    }
    const shaped = servedLayout(engine, input, input.locale ?? locale, (request) => {
      const key = `${request.family}\0${String(request.weight)}\0${request.italic ? "1" : "0"}`
      const face = ready.get(key)
      if (face === undefined) {
        queued.set(key, request)
        return undefined
      }
      if (face !== null && !engine.hasFace(face)) {
        ready.delete(key)
        queued.set(key, request)
        return undefined
      }
      return face
    })
    if (shaped === undefined || shaped.pending) {
      pending = true
      return undefined
    }
    return {
      ...shaped,
      lines: shaped.lines.map((line) => ({
        ...line.range,
        advance: line.advance,
        faces: line.faces.map(({ range, face, ascent, descent }) => ({
          ...range,
          face: painted.get(face)!,
          metrics: { ascent, descent },
        })),
        glyphs: line.glyphs,
        ...(line.display === undefined ? {} : { display: line.display }),
      })),
    }
  })
  try {
    while (!stopped()) {
      pending = false
      layout(measure)
      if (!pending) return measure
      if (queued.size === 0) break
      const requests = [...queued]
      queued.clear()
      const loaded = await Promise.allSettled(
        requests.map(async ([key, { family, weight, italic }]) => {
          try {
            const manifest = await fonts.family(family)
            if (stopped()) return
            const file = manifest.ok ? pickServedFace(manifest.faces, weight, italic) : undefined
            if (file === undefined) {
              if (requireFonts) throw new Error("No served face available")
              ready.set(key, null)
              return
            }
            if (!pins.has(file.url)) pins.set(file.url, engine.pinFace(fontRevision, file.url))
            const [low, high] = weightRange(file)
            const clamped = Math.min(high, Math.max(low, weight))
            const face = await engine.prepareFace({
              revision: fontRevision,
              key: file.url,
              axes: { wght: clamped, opsz: pinnedOpticalSize },
              read: async () => {
                const bytes = await fonts.file(family, file.file)
                if (bytes === undefined) throw new Error("Served face unavailable")
                return new Uint8Array(bytes)
              },
            })
            ready.set(key, face)
            painted.set(face, exactFace(file, clamped, face))
          } catch (cause) {
            if (requireFonts)
              throw new Error(`Unable to load ${family} at weight ${String(weight)}${italic ? " italic" : ""}`, {
                cause,
              })
            throw cause
          }
        }),
      )
      const failed = loaded.find((result) => result.status === "rejected")
      if (failed !== undefined) throw failed.reason
    }
    return "fonts"
  } catch (error) {
    if (requireFonts) throw error
    return "fonts"
  } finally {
    for (const release of pins.values()) release()
  }
}
