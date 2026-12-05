import { servedFontAlias } from "@airdesign/fonts"
import { fontsFor } from "@airdesign/render"
import { useEffect, useState, type ComponentProps } from "react"
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtCount,
  ChainOfThoughtLine,
  ChainOfThoughtStep,
} from "@/components/ai-elements/chain-of-thought"
import { airaCopy } from "@/copy/aira-copy"
import type { ReplyPiece, StepLine } from "@/aira/aira-steps"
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

type Shown = { readonly line: StepLine; readonly moving: boolean }

function RunningLine({ line, moving, ...props }: Shown & ComponentProps<typeof ChainOfThoughtLine>) {
  return (
    <ChainOfThoughtLine
      data-tool-state={moving ? "working" : "queued"}
      status={moving ? "running" : "queued"}
      {...props}
    >
      {moving ? (
        <span className="aira-sheen" data-text={line.text}>
          {line.text}
        </span>
      ) : (
        line.text
      )}
    </ChainOfThoughtLine>
  )
}

function useHandOff(running: Shown | undefined, finished: readonly StepLine[]): Shown | undefined {
  const [seen, setSeen] = useState<{ readonly running?: Shown; readonly leaving?: Shown }>(() =>
    running === undefined ? {} : { running },
  )
  if (seen.running?.line.id !== running?.line.id) {
    const done = seen.running !== undefined && finished.some(({ id }) => id === seen.running?.line.id)
    setSeen({
      ...(running === undefined ? {} : { running }),
      ...(done && seen.running !== undefined ? { leaving: seen.running } : {}),
    })
  }
  return seen.leaving
}

export function StepsRow({ row, activeTool }: { readonly row: StepsPiece; readonly activeTool: string | undefined }) {
  const running = row.running
  const shown = running === undefined ? undefined : { line: running, moving: running.id === activeTool }
  const leaving = useHandOff(shown, row.finished)
  const [gone, setGone] = useState<string | undefined>(undefined)
  const lifting = leaving !== undefined && leaving.line.id !== gone ? leaving : undefined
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
      {shown === undefined && lifting === undefined ? null : (
        <div className="relative w-full min-w-0" data-aira-step-slot>
          {lifting === undefined ? null : (
            <RunningLine
              key={`leaving-${lifting.line.id}`}
              {...lifting}
              aria-hidden="true"
              data-aira-step-leaving
              className="aira-step-leave pointer-events-none absolute top-0 left-0"
              onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) setGone(lifting.line.id)
              }}
            />
          )}
          {shown === undefined ? null : <RunningLine key={shown.line.id} {...shown} className="aira-step-enter" />}
        </div>
      )}
    </div>
  )
}
