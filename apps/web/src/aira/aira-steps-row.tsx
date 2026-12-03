import { servedFontAlias } from "@airdesign/fonts"
import { fontsFor } from "@airdesign/render"
import { useEffect, useState } from "react"
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtCount,
  ChainOfThoughtLine,
  ChainOfThoughtStep,
} from "@/components/ai-elements/chain-of-thought"
import { airaCopy } from "@/copy/aira-copy"
import type { ReplyPiece } from "@/aira/aira-steps"
import { cn } from "@/lib/class-names"
import "./aira-steps-row.css"

const reasonFonts = [
  { script: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, font: "Noto Sans JP" },
  { script: /\p{Script=Arabic}/u, font: "Noto Sans Arabic" },
] as const

export function StepReason({ text, className }: { readonly text: string; readonly className?: string }) {
  const names = reasonFonts.filter(({ script }) => script.test(text)).map(({ font }) => font)
  useEffect(() => {
    const loader = fontsFor(document)
    for (const name of names) void loader?.load(name)
  }, [text])
  const fontFamily =
    names.length === 0
      ? undefined
      : ['"Inter Variable"', ...names.map((name) => `"${servedFontAlias(name)}"`), "sans-serif"].join(", ")
  return (
    <p
      data-step-reason
      className={cn("text-xs leading-[1.5] [overflow-wrap:anywhere] text-muted-foreground", className ?? "pl-4.5")}
      style={{ fontFamily }}
    >
      {text}
    </p>
  )
}

type StepsPiece = Extract<ReplyPiece, { kind: "steps" }>

function RollingNumber({ value }: { readonly value: number }) {
  const [shown, setShown] = useState<{ readonly value: number; readonly previous?: number }>({ value })
  if (shown.value !== value) setShown({ value, previous: shown.value })
  const rolling = shown.previous !== undefined
  return (
    <span className="aira-roll">
      {rolling ? (
        <span
          key={`out-${String(shown.previous)}-${String(value)}`}
          aria-hidden="true"
          className="aira-roll-out"
          onAnimationEnd={() => setShown({ value })}
        >
          {shown.previous}
        </span>
      ) : null}
      <span key={`in-${String(value)}`} className={rolling ? "aira-roll-in" : undefined}>
        {value}
      </span>
    </span>
  )
}

function FinishedSteps({ lines }: { readonly lines: StepsPiece["finished"] }) {
  return (
    <ChainOfThought>
      <ChainOfThoughtCount>
        <RollingNumber value={lines.length} />
        <span>{airaCopy.stepsDone(lines.length)}</span>
      </ChainOfThoughtCount>
      <ChainOfThoughtContent>
        {lines.map((line) => (
          <ChainOfThoughtStep key={line.id} data-tool-state="done">
            {line.text}
          </ChainOfThoughtStep>
        ))}
      </ChainOfThoughtContent>
    </ChainOfThought>
  )
}

export function StepsRow({ row, activeTool }: { readonly row: StepsPiece; readonly activeTool: string | undefined }) {
  const running = row.running
  const moving = running !== undefined && running.id === activeTool
  return (
    <div className="flex flex-col items-start gap-1">
      {row.finished.length === 0 ? null : <FinishedSteps lines={row.finished} />}
      {row.failed.map((failed) => (
        <div key={failed.text} className="flex flex-col">
          <ChainOfThoughtLine data-tool-state={failed.state} status={failed.state === "refused" ? "error" : "stopped"}>
            {failed.text}
          </ChainOfThoughtLine>
          {failed.reasons.map((reason) => (
            <StepReason key={reason} text={reason} />
          ))}
        </div>
      ))}
      {running === undefined ? null : (
        <ChainOfThoughtLine
          key={running.id}
          className="aira-step-enter"
          data-tool-state={moving ? "working" : "queued"}
          status={moving ? "running" : "queued"}
        >
          {moving ? (
            <span className="aira-sheen" data-text={running.text}>
              {running.text}
            </span>
          ) : (
            running.text
          )}
        </ChainOfThoughtLine>
      )}
    </div>
  )
}
