import { useCallback, useEffect, useState } from "react"
import { tabTitleOf } from "@/copy/product-copy"
import { airaCopy } from "@/copy/aira-copy"

type News = (title: string) => string

export function useAiraTabTitle(title: string): (news?: News) => void {
  const [away, setAway] = useState<{ readonly news: News } | null>(null)
  useEffect(() => {
    if (title === "" && away === null) return
    const before = document.title
    const name = title === "" ? before : tabTitleOf(title)
    document.title = away?.news(name) ?? name
    return () => {
      document.title = before
    }
  }, [title, away])
  useEffect(() => {
    const seen = () => {
      if (!document.hidden) setAway(null)
    }
    document.addEventListener("visibilitychange", seen)
    return () => document.removeEventListener("visibilitychange", seen)
  }, [])
  return useCallback((news = airaCopy.finishedTab) => setAway({ news }), [])
}
