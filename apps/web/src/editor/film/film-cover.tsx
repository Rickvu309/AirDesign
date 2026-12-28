import { useState } from "react"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { filmCover } from "@/film-read/film-picture"
import type { AnyFilm } from "@/film-read/read-film"
import { saveFile } from "@/lib/save-file"

const words = filmCopy.export

export type Cover = { readonly film: AnyFilm; readonly size: number; readonly name: string }

const hasFlats = ({ shots }: AnyFilm) => shots.some((shot) => shot.skipped !== true && "layers" in shot)

export function SaveCover({ deck, cover }: { readonly deck: string; readonly cover: Cover }) {
  const [covering, setCovering] = useState(false)
  const { film, size, name } = cover
  if (!hasFlats(film)) return null
  const save = async () => {
    setCovering(true)
    const blob = await filmCover(deck, film, size).catch(() => null)
    setCovering(false)
    if (blob === null) toast.refusal(words.noCover)
    else saveFile({ blob, name })
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="dense-dialog"
      disabled={covering}
      aria-label={covering ? words.covering : undefined}
      onClick={() => void save()}
    >
      {words.cover}
    </Button>
  )
}
