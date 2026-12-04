import { useCallback, useEffect, useState } from "react"
import { tabTitleOf } from "@/copy/product-copy"
import { airaCopy } from "@/copy/aira-copy"

export function useAiraTabTitle(title: string): () => void {
  const [airaFinishedAway, setAiraFinishedAway] = useState(false)
  useEffect(() => {
    if (title === "" && !airaFinishedAway) return
    const before = document.title
    const name = title === "" ? before : tabTitleOf(title)
    document.title = airaFinishedAway ? airaCopy.finishedTab(name) : name
    return () => {
      document.title = before
    }
  }, [title, airaFinishedAway])
  useEffect(() => {
    const seen = () => {
      if (!document.hidden) setAiraFinishedAway(false)
    }
    document.addEventListener("visibilitychange", seen)
    return () => document.removeEventListener("visibilitychange", seen)
  }, [])
  return useCallback(() => setAiraFinishedAway(true), [])
}
