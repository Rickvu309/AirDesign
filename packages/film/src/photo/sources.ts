import type { Material } from "../film.js"
import type { Letters } from "../letters/letters.js"

export type Media = (id: string) => Promise<Blob>
export type Sources = {
  readonly image: (id: string) => Promise<ImageBitmap>
  readonly still: (shot: string, beat: number) => Promise<ImageBitmap>
  readonly letters: (face?: string) => Promise<Letters>
  readonly steady: (shot: string, beat: number) => Promise<ImageBitmap>
}

export const wholeOf = async ({ from }: Material, { image, still }: Sources): Promise<ImageBitmap> =>
  "media" in from ? image(from.media) : still(from.shot, from.beat)

export async function allOf<Items extends readonly unknown[]>(
  coming: { readonly [At in keyof Items]: Promise<Items[At]> | Items[At] },
  drop: (item: Items[number]) => void,
): Promise<Items> {
  const settled = await Promise.allSettled(coming)
  const failed = settled.find((each) => each.status === "rejected")
  if (failed === undefined) return settled.map((each) => (each as PromiseFulfilledResult<unknown>).value) as never
  for (const each of settled) if (each.status === "fulfilled") drop(each.value as Items[number])
  throw failed.reason
}
