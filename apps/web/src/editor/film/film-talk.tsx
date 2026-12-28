import type * as doom from "@airdesign/doom"
import { type RefObject, useCallback, useEffect, useMemo, useState } from "react"
import { AiraDeckPanel, type SlidePicture } from "@/aira/aira-deck-panel"
import type { AiraNow, AiraRemote } from "@/aira/aira-remote"
import { type Announcement, Announcer } from "@/components/ui/announcer"
import { filmCopy } from "@/copy/film-copy"
import type { EditingRuns } from "@/editing/use-editing-now"
import type { FilmRead } from "@/film-read/read-film"
import type { ShownPlayer } from "@/film-watch/use-film-player"
import { useDoomSlice } from "@/lib/doom-slice"
import { useWatchedValue } from "@/lib/watched"
import { type EditorClient, EditorToaster } from "../deck-session/index"
import { filmSuggestions, sameSuggestions } from "./film-starters"
import { broughtTo } from "./film-tray"
import { onceAsked } from "./once-asked"
import { useFilmPhotos } from "./use-film-photos"
import { useShownShots } from "./use-shown-shots"

export { FilmStart } from "./film-start"

const noShots: readonly string[] = []
const suggested = (view: doom.Doom) => filmSuggestions(view, noShots)
const silent = () => undefined
const asMade = (view: doom.Doom) => view

type Shown = Pick<Parameters<typeof useShownShots>[1], "layers" | "busy"> & { readonly player: ShownPlayer }

function ShownShots({
  client,
  talk,
  ...shown
}: Shown & { readonly client: EditorClient; readonly talk: AiraNow | null }) {
  const watching = useWatchedValue(shown.player.watching)
  useShownShots(client, { ...shown, talk, seen: asMade, busy: shown.busy || watching })
  return null
}

export function FilmTalk({
  client,
  Slide,
  assetUrl,
  editingRuns,
  wide,
  shots,
  starting,
  blank,
  shown,
  onShot,
  onWorking,
  onNow,
  onSending,
  remote,
}: {
  readonly client: EditorClient
  readonly Slide: SlidePicture
  readonly assetUrl: (asset: string) => string | undefined
  readonly editingRuns: EditingRuns
  readonly wide: FilmRead["wide"]
  readonly shots: readonly doom.NodeId[]
  readonly starting: boolean
  readonly blank: boolean
  readonly shown: Shown | null
  readonly onShot: (shot: doom.NodeId) => void
  readonly onWorking: (working: boolean) => void
  readonly onNow: (now: AiraNow) => void
  readonly onSending: (sending: boolean) => void
  readonly remote: RefObject<AiraRemote | null>
}) {
  const [said, setSaid] = useState<Announcement | null>(null)
  const say = (text: string) => setSaid((last) => ({ text, odd: last?.odd !== true }))
  const photos = useFilmPhotos(client, client.deck, { say, used: silent, landed: silent, look: silent })
  const { busy } = photos
  useEffect(() => onSending(busy), [busy, onSending])
  const [talk, setTalk] = useState<AiraNow | null>(null)
  const told = useMemo(() => {
    const once = onceAsked(client.deck, onNow)
    return (now: AiraNow) => {
      setTalk(now)
      once(now)
    }
  }, [client, onNow])
  const suggestions = useDoomSlice(client, suggested, sameSuggestions)
  const take = useCallback((files: readonly File[], lost?: () => void) => photos.add(files, undefined, lost), [photos])
  return (
    <>
      <EditorToaster />
      <Announcer message={said} />
      {shown === null ? null : <ShownShots client={client} talk={talk} {...shown} />}
      <AiraDeckPanel
        deck={client}
        editingRuns={editingRuns}
        Slide={Slide}
        hasSlides={!blank}
        assetUrl={assetUrl}
        slides={shots}
        onSlide={onShot}
        onWorking={onWorking}
        remote={remote}
        onNow={told}
        welcome="docked"
        suggestions={suggestions}
        photos={broughtTo(client.deck, wide, photos, take)}
        opening={starting ? filmCopy.start.opening : undefined}
      />
    </>
  )
}
