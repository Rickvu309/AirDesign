import { ChainOfThoughtLine, type StepStatus } from "@/components/ai-elements/chain-of-thought"
import type { AiraStep } from "@/aira/aira-loop"
import { airaCopy } from "@/copy/aira-copy"

export function AiraReviewLine({
  piece,
  status,
}: {
  piece: Extract<AiraStep, { kind: "review" }>
  status: StepStatus | undefined
}) {
  const text =
    piece.state === "working"
      ? airaCopy.reviewingSlides(piece.slides)
      : piece.state === "done"
        ? piece.fixes === 0
          ? airaCopy.reviewClear
          : airaCopy.reviewFixes(piece.fixes)
        : piece.state === "stopped"
          ? airaCopy.reviewStopped
          : airaCopy.reviewUnavailable
  return (
    <ChainOfThoughtLine data-aira-review={piece.state} status={status}>
      {text}
    </ChainOfThoughtLine>
  )
}
