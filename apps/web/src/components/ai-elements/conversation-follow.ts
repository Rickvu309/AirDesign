import { useCallback, useEffect, useRef, useState } from "react"

const latestSlack = 8

export function useConversationFollow(key: unknown) {
  const viewport = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const followedTo = useRef(0)
  const [away, setAway] = useState(false)

  const follow = useCallback((box: HTMLElement) => {
    box.scrollTop = box.scrollHeight
    followedTo.current = box.scrollTop
  }, [])

  const toLatest = useCallback(() => {
    following.current = true
    setAway(false)
    const box = viewport.current
    if (box !== null) follow(box)
  }, [follow])

  const readHere = useCallback(() => {
    following.current = false
  }, [])

  useEffect(() => {
    const box = viewport.current
    const inner = content.current
    if (box === null || inner === null) return
    const observer = new ResizeObserver(() => {
      if (following.current) follow(box)
      else {
        const atLatest = box.scrollHeight - box.scrollTop - box.clientHeight <= latestSlack
        following.current = atLatest
        setAway(!atLatest)
      }
    })
    observer.observe(box)
    observer.observe(inner)
    return () => observer.disconnect()
  }, [key, follow])

  const onScroll = useCallback(() => {
    const box = viewport.current
    if (box === null) return
    if (following.current && box.scrollTop >= followedTo.current - latestSlack) return
    const atLatest = box.scrollHeight - box.scrollTop - box.clientHeight <= latestSlack
    following.current = atLatest
    if (atLatest) followedTo.current = box.scrollTop
    setAway(!atLatest)
  }, [])

  return { viewport, content, away, toLatest, readHere, onScroll }
}
