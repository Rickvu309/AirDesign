import { servedFontAlias } from "@airdesign/fonts"
import { fontsFor } from "@airdesign/render"
import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtCount,
  ChainOfThoughtLine,
  ChainOfThoughtStep,
} from "@/components/ai-elements/chain-of-thought"
import { airaCopy } from "@/copy/aira-copy"
import type { LineEnd } from "@/aira/aira-run-views"
import type { ReplyPiece } from "@/aira/aira-steps"
import { hoppedWord, type HoppedWord, type WordFix } from "@/aira/aira-word-hops"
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

type FixLine = WordFix & { readonly text: string; readonly hop?: HoppedWord }

const hopWait = 300
const hopLength = 460
const hopHold = 900
const hopArc = 14
const hopEasing = "cubic-bezier(0.77, 0, 0.175, 1)"

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

function fixLines(fixes: readonly WordFix[], lineEnd: ((node: string) => LineEnd) | undefined): readonly FixLine[] {
  return fixes.map((fix) => {
    const { slide, text } = lineEnd?.(fix.node) ?? {}
    const hop = hoppedWord(text)
    return { ...fix, text: airaCopy.wordKept(hop?.word, slide), ...(hop === undefined ? {} : { hop }) }
  })
}

function hopHome(word: HTMLElement, home: () => void) {
  const first = word.getBoundingClientRect()
  flushSync(home)
  if (reducedMotion()) {
    word.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: "ease" })
    return
  }
  const last = word.getBoundingClientRect()
  const x = first.left - last.left
  const y = first.top - last.top
  word.animate(
    [
      { transform: `translate(${String(x)}px, ${String(y)}px)` },
      { transform: `translate(${String(x / 2)}px, ${String(y / 2 - hopArc)}px)`, offset: 0.45 },
      { transform: "none" },
    ],
    { duration: hopLength, easing: hopEasing },
  )
}

function WordHop({ fix, onFolded }: { readonly fix: FixLine; readonly onFolded: () => void }) {
  const word = useRef<HTMLSpanElement>(null)
  const [home, setHome] = useState(false)
  const [folding, setFolding] = useState(false)
  useEffect(() => {
    const hop =
      fix.hop === undefined
        ? undefined
        : window.setTimeout(() => {
            if (word.current !== null) hopHome(word.current, () => setHome(true))
          }, hopWait)
    const fold = window.setTimeout(() => setFolding(true), hopWait + hopLength + hopHold)
    return () => {
      window.clearTimeout(hop)
      window.clearTimeout(fold)
    }
  }, [])
  return (
    <div
      data-aira-word-hop={home ? "home" : "alone"}
      className={cn("flex w-full min-w-0 flex-col gap-1", folding ? "aira-hop-fold" : "aira-step-enter")}
      onAnimationEnd={(event) => {
        if (folding && event.target === event.currentTarget) onFolded()
      }}
    >
      <ChainOfThoughtLine>{fix.text}</ChainOfThoughtLine>
      {fix.hop === undefined ? null : (
        <p aria-hidden="true" className="aira-hop-text ml-4.5">
          {fix.hop.cut ? "… " : null}
          {fix.hop.before}{" "}
          <span ref={word} className={home ? "inline-block" : "block"}>
            {fix.hop.word}
          </span>
        </p>
      )}
    </div>
  )
}

function FinishedSteps({
  lines,
  fixes,
}: {
  readonly lines: StepsPiece["finished"]
  readonly fixes: readonly FixLine[]
}) {
  return (
    <ChainOfThought>
      <ChainOfThoughtCount>
        <RollingNumber value={lines.length + fixes.length} />
        <span>{airaCopy.stepsDone(lines.length + fixes.length)}</span>
      </ChainOfThoughtCount>
      <ChainOfThoughtContent>
        {lines.map((line) => [
          <ChainOfThoughtStep key={line.id} data-tool-state="done">
            {line.text}
          </ChainOfThoughtStep>,
          ...fixes
            .filter((fix) => fix.step === line.id)
            .map((fix) => (
              <ChainOfThoughtStep key={`kept-${fix.node}`} data-aira-word-kept={fix.node}>
                {fix.text}
              </ChainOfThoughtStep>
            )),
        ])}
      </ChainOfThoughtContent>
    </ChainOfThought>
  )
}

export function StepsRow({
  row,
  activeTool,
  lineEnd,
  hopsAtOpen = [],
}: {
  readonly row: StepsPiece
  readonly activeTool: string | undefined
  readonly lineEnd?: ((node: string) => LineEnd) | undefined
  readonly hopsAtOpen?: readonly string[]
}) {
  const running = row.running
  const moving = running !== undefined && running.id === activeTool
  const [folded, setFolded] = useState(
    () => new Set(row.fixes?.flatMap(({ node }) => (hopsAtOpen.includes(node) ? [] : [node]))),
  )
  const fixes = fixLines(row.fixes ?? [], lineEnd)
  const hopping = fixes.filter(({ node }) => !folded.has(node))
  return (
    <div className="flex flex-col items-start gap-1">
      {row.finished.length === 0 ? null : (
        <FinishedSteps lines={row.finished} fixes={fixes.filter(({ node }) => folded.has(node))} />
      )}
      {hopping.map((fix) => (
        <WordHop key={fix.node} fix={fix} onFolded={() => setFolded((before) => new Set([...before, fix.node]))} />
      ))}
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
