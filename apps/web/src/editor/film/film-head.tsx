import { useMemo } from "react"
import { AirdesignMark } from "@/components/ui/airdesign-mark"
import { productCopy } from "@/copy/product-copy"
import { useDoomSlice } from "@/lib/doom-slice"
import { deckName, type EditorClient, renameDeck } from "../deck-session/index"
import type { EditorStart } from "../shell/index"
import { DeckTitle, Island, LiveSaveStatus } from "../slide-list/index"
import { ViewOnlyMark } from "../viewer/index"

export function FilmHead({
  client,
  start,
  viewOnly,
  viewer,
}: {
  readonly client: EditorClient
  readonly start: EditorStart
  readonly viewOnly: boolean
  readonly viewer: boolean
}) {
  const title = useDoomSlice(client, deckName)
  const save = useMemo(() => ({ client, sample: start.save }), [client, start.save])
  return (
    <div className="absolute top-3 left-3 z-10">
      <Island>
        <a
          href="/"
          aria-label={productCopy.goToDecks}
          className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-black/4"
        >
          <AirdesignMark size={20} />
        </a>
        <DeckTitle
          title={title}
          className="max-w-60 pr-2 pl-0.5"
          {...(viewOnly ? {} : { onRename: (name: string) => renameDeck(client, name) })}
        />
        {viewOnly ? null : <LiveSaveStatus source={save} className="max-w-52 shrink-0" />}
        <ViewOnlyMark shown={viewer} />
      </Island>
    </div>
  )
}
