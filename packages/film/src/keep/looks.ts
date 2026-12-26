import { type FilmShot, isFlat, type Scene, speaks } from "../film.js"

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes).slice(0, 16)].map((byte) => byte.toString(16).padStart(2, "0")).join("")

const nameOf = async (bytes: BufferSource): Promise<string> => hex(await crypto.subtle.digest("SHA-256", bytes))

export const keyOf = async (parts: unknown): Promise<string> => nameOf(new TextEncoder().encode(JSON.stringify(parts)))

export type Looks = {
  readonly shot: (shot: FilmShot) => Promise<string>
  readonly material: (id: string) => Promise<string | null>
}

export function looksIn({ material, shown, face }: Scene): Looks {
  const materials = new Map<string, Promise<string | null>>()

  async function shotLook(shot: FilmShot): Promise<string> {
    if (isFlat(shot)) {
      const { id: _, skipped: __, sounds: ___, bed: ____, same, ...drawn } = shot
      return keyOf(drawn.before === undefined ? drawn : { ...drawn, same })
    }
    const { id: _, skipped: __, ...drawing } = shot
    const casts = await Promise.all(drawing.actors.map(async ({ cast }) => materialLook(cast)))
    return keyOf([drawing, casts, speaks(shot) ? (face ?? "") : null])
  }

  async function lookOf(id: string): Promise<string | null> {
    const found = material.find((each) => each.id === id)
    if (found === undefined) return null
    const { from, frames, made = {}, face, sides, thick, core, colors } = found
    const { cut, empty, depth } = made
    const own = [frames, cut, empty, depth, face, thick, core, colors, ...(sides === undefined ? [] : [sides])]
    if ("media" in from) return keyOf([from.media, own])
    const shot = shown.find((each) => each.id === from.shot)
    return shot === undefined ? null : keyOf([await shotLook(shot), from.beat, own])
  }

  async function materialLook(id: string): Promise<string | null> {
    const look = materials.get(id) ?? lookOf(id)
    materials.set(id, look)
    return look
  }

  return { shot: shotLook, material: materialLook }
}
