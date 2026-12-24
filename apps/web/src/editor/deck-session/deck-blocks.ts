import { deckProduct, type Doom } from "@airdesign/doom"
import { blocksOnDeck, loadBlocks, unloadedBlocks } from "@airdesign/taste/browser"
import { useEffect, useState } from "react"
import { designFileCopy } from "@/copy/design-copy"
import { useDoomSlice, type LiveView } from "@/lib/doom-slice"
import { tellRefusal } from "./refusal-told"

const named = new WeakMap<Doom, readonly string[]>()

function blocksOf(view: Doom): readonly string[] {
  const held = named.get(view)
  if (held !== undefined) return held
  const names = blocksOnDeck(view)
  named.set(view, names)
  return names
}

const namesOf = (view: Doom): string => blocksOf(view).join(" ")

export const loadDeckBlocks = (view: Doom): Promise<void> => loadBlocks(blocksOf(view))

export function useDeckBlocks(client: LiveView): { readonly loading: boolean; readonly held: () => boolean } {
  const names = useDoomSlice(client, namesOf)
  const missing = names === "" ? "" : unloadedBlocks(names.split(" ")).join(" ")
  const [failed, setFailed] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = () => {
    setFailed(null)
    setAttempt((count) => count + 1)
  }
  useEffect(() => {
    if (missing === "") return
    let live = true
    let settled = false
    let back = false
    const online = () => {
      if (settled) retry()
      else back = true
    }
    window.addEventListener("online", online)
    loadBlocks(missing.split(" ")).then(
      () => {
        if (live) setAttempt((count) => count + 1)
      },
      () => {
        settled = true
        if (!live) return
        if (back) retry()
        else setFailed(missing)
      },
    )
    return () => {
      live = false
      window.removeEventListener("online", online)
    }
  }, [missing, attempt])
  const stuck = failed !== null && failed === missing
  const held = () => {
    if (unloadedBlocks(blocksOf(client.view())).length === 0) return false
    tellRefusal(designFileCopy[deckProduct(client.view())].blocksFailed)
    retry()
    return true
  }
  return { loading: missing !== "" && !stuck, held }
}
