import { fontFamily, servedFontAlias } from "@airdesign/fonts"
import { fontsFor } from "@airdesign/render"
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { flushSync } from "react-dom"
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtCount,
  ChainOfThoughtLine,
  ChainOfThoughtStep,
} from "@/components/ai-elements/chain-of-thought"
import { airaCopy } from "@/copy/aira-copy"
import { reducedMotion } from "@/editing/trace-spark"
import { useWatched, type LineEnd, type LineFace, type RunSlides } from "@/aira/aira-run-views"
import type { ReplyPiece } from "@/aira/aira-steps"
import { cutMark, hoppedWord, type WordFix } from "@/aira/aira-word-hops"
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

type FixLine = WordFix & { readonly text: string; readonly line?: string; readonly face?: LineFace }

const hopWait = 300
const hopLength = 460
const hopHold = 900
const hopArc = 14
const hopEasing = "cubic-bezier(0.77, 0, 0.175, 1)"
const foldLength = 220
const foldEasing = "cubic-bezier(0.23, 1, 0.32, 1)"

function fixLines(fixes: readonly WordFix[], lineEnd: ((node: string) => LineEnd) | undefined): readonly FixLine[] {
  return fixes.map((fix) => {
    const { slide, text, face } = lineEnd?.(fix.node) ?? {}
    const hop = hoppedWord(text)
    return {
      ...fix,
      text: airaCopy.wordKept(hop?.word, slide),
      ...(hop === undefined || text === undefined ? {} : { line: text }),
      ...(face === undefined ? {} : { face }),
    }
  })
}

function hopHome(word: HTMLElement, box: HTMLElement, home: () => void) {
  const first = word.getBoundingClientRect()
  const tall = box.offsetHeight
  flushSync(home)
  if (reducedMotion().matches) {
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
  box.animate([{ height: `${String(tall)}px` }, { height: `${String(box.offsetHeight)}px` }], {
    duration: hopLength,
    easing: hopEasing,
  })
}

function foldAway(block: HTMLElement): Promise<unknown> {
  if (reducedMotion().matches)
    return block.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: "forwards" }).finished
  const gap =
    block.nextElementSibling === null ? 0 : parseFloat(getComputedStyle(block.parentElement ?? block).rowGap) || 0
  block.style.overflow = "hidden"
  return block.animate(
    [
      {
        height: `${String(block.offsetHeight)}px`,
        marginBottom: "0px",
        opacity: 1,
        filter: "blur(0)",
        transform: "none",
      },
      {
        height: "0px",
        marginBottom: `${String(-gap)}px`,
        opacity: 0,
        filter: "blur(4px)",
        transform: "translateY(-12px)",
      },
    ],
    { duration: foldLength, easing: foldEasing, fill: "forwards" },
  ).finished
}

function WordHop({ fix, onFolded }: { readonly fix: FixLine; readonly onFolded: () => void }) {
  const block = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLParagraphElement>(null)
  const twin = useRef<HTMLSpanElement>(null)
  const word = useRef<HTMLSpanElement>(null)
  const [hop, setHop] = useState(() => hoppedWord(fix.line))
  const [home, setHome] = useState(false)
  useLayoutEffect(() => {
    const fitted = () => {
      const room = box.current?.parentElement?.clientWidth
      const measure = twin.current
      if (room === undefined || measure === null || box.current === null) return
      const chrome = box.current.offsetWidth - box.current.clientWidth + 20
      setHop(
        hoppedWord(fix.line, (line) => {
          measure.textContent = line
          return measure.offsetWidth + chrome <= room
        }),
      )
    }
    fitted()
    if (fix.face !== undefined) void fontsFor(document)?.load(fix.face.family).then(fitted)
  }, [fix.line, fix.face])
  useEffect(() => {
    const hopping = window.setTimeout(() => {
      if (word.current !== null && box.current !== null) hopHome(word.current, box.current, () => setHome(true))
    }, hopWait)
    const folding = window.setTimeout(
      () => {
        if (block.current !== null) void foldAway(block.current).then(onFolded)
      },
      hopWait + hopLength + hopHold,
    )
    return () => {
      window.clearTimeout(hopping)
      window.clearTimeout(folding)
    }
  }, [])
  const face: CSSProperties =
    fix.face === undefined ? {} : { fontFamily: fontFamily(fix.face.family), fontWeight: fix.face.weight }
  return (
    <div
      ref={block}
      data-aira-word-hop={home ? "home" : "alone"}
      className="aira-step-enter relative flex w-full min-w-0 flex-col items-start gap-1.5"
    >
      <p className="text-[length:var(--type-caption)] text-muted-foreground">{fix.text}</p>
      {hop === undefined ? null : (
        <>
          <span ref={twin} aria-hidden="true" className="aira-hop-text aira-hop-twin" style={face} />
          <p ref={box} aria-hidden="true" className="aira-hop-text" style={face}>
            <span className="whitespace-nowrap">
              {hop.cut ? cutMark : null}
              {hop.before}
            </span>{" "}
            <span ref={word} className={home ? "inline-block" : "block"}>
              {hop.word}
            </span>
          </p>
        </>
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
  watch,
  hopsAtOpen = [],
}: {
  readonly row: StepsPiece
  readonly activeTool: string | undefined
  readonly lineEnd?: ((node: string) => LineEnd) | undefined
  readonly watch?: RunSlides["subscribe"]
  readonly hopsAtOpen?: readonly string[]
}) {
  const running = row.running
  const moving = running !== undefined && running.id === activeTool
  const [folded, setFolded] = useState(
    () => new Set(row.fixes?.flatMap(({ node }) => (hopsAtOpen.includes(node) ? [] : [node]))),
  )
  useWatched(watch, () => JSON.stringify(fixLines(row.fixes ?? [], lineEnd)))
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
