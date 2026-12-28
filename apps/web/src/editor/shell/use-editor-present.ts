import { useRef } from "react"
import type * as doom from "@airdesign/doom"
import { useDrawingsAhead } from "@/editing/next-pictures"
import type { AssetUrls } from "@/editing/use-asset-urls"
import { usePresentKeys } from "@/present/present-keys"
import type { EditorClient } from "../deck-session/index"
import { useLatestCallback } from "../slide-list/index"
import { useDeckPresent } from "../viewer/index"

export function useEditorPresent(
  client: EditorClient,
  slides: readonly doom.NodeId[],
  current: number,
  presentable: boolean,
  onCurrent: (slide: doom.NodeId) => void,
  lead: AssetUrls["lead"],
) {
  const presentButton = useRef<HTMLButtonElement>(null)
  const present = useDeckPresent(client, slides, current, (at) => {
    const landed = slides[at]
    if (landed !== undefined) onCurrent(landed)
    setTimeout(() => presentButton.current?.focus({ preventScroll: true }))
  })
  useDrawingsAhead(lead, client.view, slides, present.show?.at ?? current, present.show !== null)
  usePresentKeys(presentable && present.show === null, (from) => present.start(from === "first" ? 0 : current))
  return { present, presentButton, startPresent: useLatestCallback(present.start) }
}
