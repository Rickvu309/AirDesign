import { useEffect, useRef, useState } from "react"

const shownMilliseconds = 1800

export function useCopiedLink() {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = (link: string) => {
    void navigator.clipboard?.writeText(link).catch(() => undefined)
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), shownMilliseconds)
  }
  return { copied, copy }
}
