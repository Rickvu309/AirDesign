import { useRef, useState } from "react"
import type { QueuedRequest } from "@/aira/aira-queue"
import type { AiraRequest } from "@/aira/aira-target"

export function useAiraQueue(start: readonly QueuedRequest[]) {
  const [queued, setQueued] = useState(start)
  const waiting = useRef(start)
  const lastId = useRef(start.length)

  function show(next: readonly QueuedRequest[]) {
    waiting.current = next
    setQueued(next)
  }

  function take(id = waiting.current[0]?.id): QueuedRequest | undefined {
    const request = waiting.current.find((item) => item.id === id)
    if (request !== undefined) show(waiting.current.filter((item) => item.id !== id))
    return request
  }

  return {
    queued,
    take,
    waits: () => waiting.current.length > 0,
    add: (request: AiraRequest) => show([...waiting.current, { id: ++lastId.current, ...request }]),
    clear: () => show([]),
  }
}
