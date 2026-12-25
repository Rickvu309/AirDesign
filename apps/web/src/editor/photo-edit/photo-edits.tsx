import type * as doom from "@airdesign/doom"
import type { PhotoRecipe } from "@airdesign/catalog"
import { Button } from "@/components/ui/button"
import { photoCopy, turnWords } from "@/copy/photo-copy"
import { useDoomSlice } from "@/lib/doom-slice"
import { lightWords } from "./photo-bars"
import { lightByHand, lightShare, partOrder, type PhotoPart, without } from "./photo-changes"
import type { PhotoClient } from "./photo-host"
import { photoOn } from "./photo-on"
import { PhotoIcon } from "./photo-parts"
import { useStillPhoto } from "./still-photo"
import { useKnownPhoto, usePhotoDesk } from "./use-photo-desk"
import { useCallback } from "react"

type Row = { readonly part: PhotoPart; readonly name: string; readonly detail: string }

export function editRows(recipe: PhotoRecipe): readonly Row[] {
  const { straighten = 0, erase = [] } = recipe
  const share = lightShare(recipe)
  const words: Record<PhotoPart, Omit<Row, "part">> = {
    cutOut: { name: photoCopy.cutOut, detail: "" },
    erase: { name: photoCopy.erased, detail: photoCopy.places(erase.length) },
    light: { name: photoCopy.light, detail: lightByHand(recipe) || share === 0 ? photoCopy.byHand : lightWords(share) },
    look: { name: photoCopy.look, detail: "" },
    straighten: { name: photoCopy.straighten, detail: turnWords(straighten) },
  }
  return partOrder.flatMap((part) => (recipe[part] === undefined ? [] : [{ part, ...words[part] }]))
}

export function PhotoEdits({ client, node }: { readonly client: PhotoClient; readonly node: doom.NodeId }) {
  const select = useCallback((view: doom.Doom) => photoOn(view, [node]), [node])
  const same = useCallback(
    (held: ReturnType<typeof select>, next: ReturnType<typeof select>) => held?.asset === next?.asset,
    [],
  )
  const photo = useDoomSlice(client, select, same)
  const { desk } = usePhotoDesk(client)
  const known = useKnownPhoto(desk, photo?.asset)
  const still = useStillPhoto(client.deck, photo)
  if (photo === undefined || !still) return null
  const rows = known === undefined ? [] : editRows(known.recipe)
  return (
    <section
      data-design-section={photoCopy.edits}
      data-photo-edits=""
      aria-label={photoCopy.edits}
      className="flex flex-col gap-2 border-b border-line px-4 py-3 text-[length:var(--type-caption)]"
    >
      <h2 className="font-medium text-foreground">{photoCopy.edits}</h2>
      {known === undefined ? null : rows.length === 0 ? (
        <p className="text-pretty text-quiet">{photoCopy.noEdits}</p>
      ) : (
        <>
          <ul className="flex flex-col">
            {rows.map(({ part, name, detail }) => (
              <li key={part} data-photo-edit={part} className="-mr-2 flex h-7 items-center gap-2">
                <span className="text-[var(--panel-icon)]">
                  <PhotoIcon name={part} size={14} />
                </span>
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className="text-quiet tabular-nums">{detail}</span>
                <Button
                  type="button"
                  variant="panel-action"
                  size="icon-xs"
                  aria-label={photoCopy.remove(name)}
                  title={photoCopy.remove(name)}
                  onClick={() => void desk.change({ node, part, apply: without(part) })}
                >
                  <PhotoIcon name="remove" size={12} />
                </Button>
              </li>
            ))}
          </ul>
          <Button type="button" variant="panel-outline" size="sm" onClick={() => void desk.original(node)}>
            <PhotoIcon name="original" size={14} />
            {photoCopy.original}
          </Button>
        </>
      )}
    </section>
  )
}
