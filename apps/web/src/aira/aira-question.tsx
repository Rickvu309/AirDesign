import { useId } from "react"
import { Button } from "@/components/ui/button"
import type { AiraStep } from "@/aira/aira-loop"
import { airaCopy } from "@/copy/aira-copy"

export function AiraQuestionCard({
  step,
  onAnswer,
}: {
  step: Extract<AiraStep, { kind: "question" }>
  onAnswer: ((id: string, text: string) => void) | undefined
}) {
  const title = useId()
  return (
    <div
      role="group"
      aria-labelledby={title}
      data-aira-question
      className="flex flex-col gap-2.5 rounded-xl border border-line bg-white p-3 text-[length:var(--type-dense)]"
    >
      <p id={title} className="leading-snug font-semibold break-words">
        {step.question.question}
      </p>
      {step.answer !== undefined ? (
        <p className="break-words whitespace-pre-wrap text-quiet" data-aira-answer>
          {step.answer}
        </p>
      ) : onAnswer === undefined ? null : (
        <div className="flex flex-col gap-1">
          {step.question.options.map((option) => (
            <Button
              key={option}
              type="button"
              variant="panel-choice"
              size="wrap-dense"
              className="justify-start active:translate-y-0"
              data-aira-chip
              onClick={() => onAnswer(step.id, option)}
            >
              {option}
            </Button>
          ))}
          {step.held === true ? null : (
            <Button
              type="button"
              variant="ghost-line"
              size="wrap-dense"
              className="justify-start"
              onClick={() => onAnswer(step.id, airaCopy.useJudgment)}
            >
              {airaCopy.useJudgment}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
