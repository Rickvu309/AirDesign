import * as doom from "@airdesign/doom"
import { readMedia } from "@airdesign/live"
import { keepStoredMesh, waitingMeshesOf } from "@airdesign/taste"
import { useEffect, useRef, useState } from "react"
import { shareMesh } from "./figure-draws"

export function meshesIn(view: doom.Doom): readonly string[] {
  const found = new Set<string>()
  for (const node of view.nodes.values()) {
    const origin = doom.propOf(node, "origin")
    if (origin?.block === "figure") for (const sha256 of waitingMeshesOf(origin.props)) found.add(sha256)
  }
  return [...found]
}

export async function loadMeshes(
  deck: string,
  wanted: readonly string[],
  read: typeof readMedia = readMedia,
): Promise<readonly string[]> {
  const found = await read(deck, wanted, (sha256, bytes) => {
    keepStoredMesh(sha256, bytes)
    shareMesh(sha256, bytes)
  })
  return wanted.filter((sha256) => !found.has(sha256))
}

const missingRetry = 30_000

export function useStoredMeshes(deck: string, meshes: readonly string[], read: typeof readMedia = readMedia): void {
  const asked = useRef(new Set<string>())
  const missing = useRef(new Set<string>())
  const [retries, setRetries] = useState(0)

  useEffect(() => {
    const again = () => {
      if (missing.current.size === 0) return
      for (const sha256 of missing.current) asked.current.delete(sha256)
      missing.current.clear()
      setRetries((was) => was + 1)
    }
    const timer = setInterval(again, missingRetry)
    window.addEventListener("online", again)
    return () => {
      clearInterval(timer)
      window.removeEventListener("online", again)
    }
  }, [])

  useEffect(() => {
    const wanted = meshes.filter((sha256) => !asked.current.has(sha256))
    if (wanted.length === 0) return
    for (const sha256 of wanted) asked.current.add(sha256)
    void loadMeshes(deck, wanted, read).then((lost) => {
      for (const sha256 of lost) missing.current.add(sha256)
    })
  }, [deck, meshes, read, retries])
}
