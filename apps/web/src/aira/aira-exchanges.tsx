import { useCallback, useLayoutEffect, useMemo, useRef } from "react"
import type { AiraExchange } from "@/aira/aira-loop"
import { settledByRuns } from "@/aira/aira-settled"
import { withStarting, type ReplyActivity } from "@/aira/aira-activity"
import type { RunSlides } from "@/aira/aira-run-views"
import { ExchangeView, retryable } from "@/aira/aira-reply"

export function AiraExchanges({
  exchanges,
  activity,
  resets,
  runSlides,
  dealtAt,
  busy,
  answering,
  online,
  blocked,
  undoneRun,
  onExpandOutline,
  onNewChat,
  onUndo,
  onAnswer,
  onResume,
  onRetry,
}: {
  readonly exchanges: readonly AiraExchange[]
  readonly activity: ReplyActivity | undefined
  readonly resets: string | undefined
  readonly runSlides: RunSlides | undefined
  readonly dealtAt: number | undefined
  readonly busy: boolean
  readonly answering: boolean
  readonly online: boolean
  readonly blocked: boolean
  readonly undoneRun: (run: string) => boolean | undefined
  readonly onExpandOutline: () => void
  readonly onNewChat: () => void
  readonly onUndo: (exchange: number) => Promise<boolean>
  readonly onAnswer: (id: string, text: string) => boolean
  readonly onResume: () => void
  readonly onRetry: (request?: string) => void
}) {
  const latest = useRef({ onUndo, onNewChat, onAnswer, onResume, onRetry })
  useLayoutEffect(() => {
    latest.current = { onUndo, onNewChat, onAnswer, onResume, onRetry }
  })
  const stableNewChat = useCallback(() => latest.current.onNewChat(), [])
  const stableAnswer = useCallback((id: string, text: string) => latest.current.onAnswer(id, text), [])
  const stableResume = useCallback(() => latest.current.onResume(), [])
  const stableRetry = useCallback((request?: string) => latest.current.onRetry(request), [])
  const undoHandlers = useMemo(
    () => Array.from({ length: exchanges.length }, (_, index) => () => void latest.current.onUndo(index)),
    [exchanges.length],
  )
  const lastIndex = exchanges.length - 1
  return (
    <>
      {exchanges.map((exchange, index) => (
        <ExchangeView
          key={index}
          exchange={withStarting(settledByRuns(exchange, undoneRun), index === lastIndex ? activity : undefined)}
          resets={resets}
          runSlides={runSlides}
          onExpandOutline={onExpandOutline}
          dealt={index === dealtAt}
          phase={index === lastIndex ? activity?.phase : undefined}
          activeTool={index === lastIndex ? activity?.tool : undefined}
          onNewChat={busy ? undefined : stableNewChat}
          onUndo={busy ? undefined : undoHandlers[index]}
          onAnswer={answering && index === lastIndex ? stableAnswer : undefined}
          onResume={index === lastIndex && !busy && online && !blocked ? stableResume : undefined}
          onRetry={index === lastIndex && retryable(exchange) && !busy && !blocked ? stableRetry : undefined}
        />
      ))}
    </>
  )
}
