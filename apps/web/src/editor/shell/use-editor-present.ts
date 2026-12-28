import { useEffect, useRef } from "react"
import type * as doom from "@airdesign/doom"
import { picturesOn } from "@/editing/slide-screenshot-report"
import type { AssetUrls } from "@/editing/use-asset-urls"
import type { LiveView } from "@/lib/doom-slice"
import { usePresentKeys } from "@/present/present-keys"
import type { EditorClient } from "../deck-session/index"
import { useLatestCallback } from "../slide-list/index"
import { useDeckPresent } from "../viewer/index"

function useNextDrawings(
  load: AssetUrls["load"],
  client: LiveView,
  slides: readonly doom.NodeId[],
  at: number,
  presenting: boolean,
): void {
  const opened = useRef<number | null>(at)
  const [here, next] = [slides[at], slides[at + 1]]
  useEffect(() => {
    if (opened.current === at && !presenting) return
    opened.current = null
    let live = true
    const on = (slide: doom.NodeId | undefined) =>
      slide === undefined ? undefined : load(picturesOn(client.view(), slide))
    void Promise.resolve(on(here)).then(() => (live ? on(next) : undefined))
    return () => {
      live = false
    }
  }, [client, here, next, presenting])
}

export function useEditorPresent(
  client: EditorClient,
  slides: readonly doom.NodeId[],
  current: number,
  presentable: boolean,
  onCurrent: (slide: doom.NodeId) => void,
  load: AssetUrls["load"],
) {
  const presentButton = useRef<HTMLButtonElement>(null)
  const present = useDeckPresent(client, slides, current, (at) => {
    const landed = slides[at]
    if (landed !== undefined) onCurrent(landed)
    setTimeout(() => presentButton.current?.focus({ preventScroll: true }))
  })
  useNextDrawings(load, client, slides, present.show?.at ?? current, present.show !== null)
  usePresentKeys(presentable && present.show === null, (from) => present.start(from === "first" ? 0 : current))
  return { present, presentButton, startPresent: useLatestCallback(present.start) }
}
