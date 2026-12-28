import { airaTextCap } from "@airdesign/catalog"
import { AiraTargetChip } from "@/aira/aira-target-chip"
import type { AiraOpening } from "@/aira/aira-opening"
import type { AiraTarget } from "@/aira/aira-target"
import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react"
import { Paperclip } from "lucide-react"
import { PromptInput, PromptInputButton, PromptInputTextarea } from "@/components/ai-elements/prompt-input"
import { airaCopy } from "@/copy/aira-copy"
import { surfaceShadow } from "@/components/ui/shadows"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import { composing } from "@/lib/composing"
import { attachmentAccept, type AttachmentDetails } from "@/aira/aira-attachments"
import { AiraFileChips } from "@/aira/aira-file-chips"
import { recordingAccept } from "@/aira/use-brought-files"
import "./aira-composer.css"

const buttonRing = "outline-hidden"
const sendLook = cn("size-8 place-items-center rounded-full bg-white text-foreground", surfaceShadow, buttonRing)

type Morph = {
  readonly working: boolean
  readonly turn: number
  readonly leaving?: "send" | "stop" | undefined
  readonly instant?: true
}

function StopLook() {
  return (
    <>
      <span className="grid size-7 place-items-center rounded-full bg-ink">
        <span className="aira-morph-mark size-2.5 rounded-xs bg-white" />
      </span>
      <span aria-hidden="true" className="aira-orbit pointer-events-none absolute -inset-1" data-aira-orbit>
        <svg viewBox="0 0 40 40" width={40} height={40} fill="none">
          <circle
            cx="20"
            cy="20"
            r="18"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="22 91"
          />
        </svg>
      </span>
    </>
  )
}
const fileStatus = "px-3 pt-2 text-xs leading-snug"

export function AiraComposer({
  opening,
  tray,
  plan,
  target,
  onRemoveTarget,
  answering,
  draft,
  working,
  blocked,
  field,
  files,
  carrying = files.length > 0,
  reading,
  holding = false,
  fileError,
  dropping,
  recordings = false,
  onFiles,
  onRemove,
  onDraft,
  onSend,
  onStop,
  onFocusChange,
}: {
  opening?: AiraOpening | undefined
  tray?: ReactNode
  plan: ReactNode
  target: AiraTarget | undefined
  onRemoveTarget: () => void
  answering: boolean
  draft: string
  working: boolean
  blocked: string | undefined
  field: RefObject<HTMLTextAreaElement | null>
  files: readonly AttachmentDetails[]
  carrying?: boolean
  reading: boolean
  holding?: boolean
  fileError: string | undefined
  dropping: boolean
  recordings?: boolean
  onFiles: (files: readonly File[]) => void
  onRemove: (index: number) => void
  onDraft: (text: string) => void
  onSend: () => void
  onStop: () => void
  onFocusChange: (focused: boolean) => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const [morph, setMorph] = useState<Morph>({ working, turn: 0 })
  const [keyed, setKeyed] = useState(false)
  if (morph.working !== working) {
    const turn = morph.turn + 1
    setMorph(keyed ? { working, turn, instant: true } : { working, turn, leaving: morph.working ? "stop" : "send" })
    if (keyed) setKeyed(false)
  }
  const morphs = morph.turn > 0 && morph.instant !== true
  const waiting = blocked !== undefined
  const hint =
    blocked ?? (answering ? airaCopy.answerAira : working ? airaCopy.addToRequest : (opening?.hint ?? airaCopy.askAira))
  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (composing(event) || event.key !== "Enter" || event.shiftKey) return
    event.preventDefault()
    setKeyed(!working && !waiting && !reading && !holding && (draft.trim() !== "" || carrying))
    onSend()
  }
  return (
    <form
      className={cn("relative flex shrink-0 flex-col px-3 pb-3", opening !== undefined && "mx-auto w-full max-w-180")}
      onSubmit={(event) => {
        event.preventDefault()
        setKeyed(false)
        onSend()
      }}
    >
      <PromptInput
        data-waiting={waiting}
        className={cn("flex-col", dropping && "outline-2 outline-[var(--field-edge)]")}
      >
        {plan}
        {tray}
        <AiraFileChips files={files} className="px-2 pt-2" onRemove={onRemove} disabled={reading} />
        <div
          aria-live="assertive"
          aria-atomic="true"
          className={cn(fileError === undefined ? "sr-only" : fileStatus, "text-foreground")}
        >
          {fileError}
        </div>
        {reading || holding ? (
          <div role="status" className={cn(fileStatus, "text-quiet")}>
            {holding ? airaCopy.sendsWhenReady : airaCopy.readingFiles}
          </div>
        ) : null}
        {target === undefined ? null : (
          <div className="min-h-9 px-3 pt-2">
            {answering ? null : <AiraTargetChip target={target} onRemove={onRemoveTarget} />}
          </div>
        )}
        <div
          className={cn(
            "flex min-h-12 cursor-text items-end gap-2 py-2 pr-2 pl-3",
            opening !== undefined && "flex-col items-stretch pt-3 pl-4",
            waiting && "cursor-not-allowed",
          )}
          onClick={() => field.current?.focus()}
        >
          <PromptInputTextarea
            ref={field}
            aria-label={hint}
            placeholder={hint}
            maxLength={airaTextCap}
            value={draft}
            disabled={waiting}
            data-focus-edge
            className={cn(
              "py-1.5 outline-hidden placeholder:text-muted-foreground",
              opening !== undefined && "min-h-14 text-[length:var(--type-field)]",
            )}
            onChange={(event) => onDraft(event.target.value)}
            onKeyDown={onKey}
            onFocus={() => onFocusChange(true)}
            onBlur={(event) => {
              if (!event.currentTarget.disabled) onFocusChange(false)
            }}
          />
          <span
            className={cn("flex h-8 shrink-0 items-center gap-1", opening !== undefined && "justify-between -ml-2")}
          >
            <input
              ref={picker}
              type="file"
              hidden
              multiple
              accept={recordings ? `${attachmentAccept},${recordingAccept}` : attachmentAccept}
              aria-label={airaCopy.attachFiles}
              onChange={(event) => {
                onFiles(Array.from(event.currentTarget.files ?? []))
                event.currentTarget.value = ""
              }}
            />
            {working && (answering || draft.trim() !== "") ? null : (
              <PromptInputButton
                className={cn(
                  "h-8 min-w-8 gap-1.5 rounded-full text-quiet hover:bg-line hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40",
                  opening !== undefined && "px-2.5 text-[length:var(--type-dense)]",
                )}
                aria-label={opening?.attach ?? airaCopy.attachFiles}
                title={opening === undefined ? airaCopy.attachFiles : undefined}
                disabled={waiting || working || reading}
                onClick={(event) => {
                  event.stopPropagation()
                  picker.current?.click()
                }}
              >
                <Paperclip size={16} aria-hidden="true" />
                {opening?.attach}
              </PromptInputButton>
            )}
            {working && (answering || draft.trim() !== "") ? (
              <PromptInputButton
                type="submit"
                className={cn(sendLook, "disabled:cursor-not-allowed disabled:opacity-40")}
                aria-label={answering ? airaCopy.answer : airaCopy.addToRequest}
                title={answering ? airaCopy.answer : airaCopy.addToRequest}
                disabled={waiting || reading || draft.trim() === ""}
              >
                <EditorIcon name="up" size={16} />
              </PromptInputButton>
            ) : null}
            <span className="relative grid size-8 shrink-0 place-items-center" data-aira-send-slot>
              {morph.leaving === undefined ? null : (
                <span
                  key={`leaving-${String(morph.turn)}`}
                  aria-hidden="true"
                  className="aira-morph-out pointer-events-none absolute inset-0 grid place-items-center"
                  onAnimationEnd={(event) => {
                    if (event.target === event.currentTarget) setMorph((now) => ({ ...now, leaving: undefined }))
                  }}
                >
                  {morph.leaving === "stop" ? (
                    <StopLook />
                  ) : (
                    <span className={cn(sendLook, "grid")}>
                      <EditorIcon name="up" size={16} />
                    </span>
                  )}
                </span>
              )}
              {working ? (
                <PromptInputButton
                  key={`stop-${String(morph.turn)}`}
                  className={cn("size-8 rounded-full", buttonRing, morphs && "aira-morph-in")}
                  aria-label="Stop"
                  onClick={onStop}
                >
                  <StopLook />
                </PromptInputButton>
              ) : (
                <PromptInputButton
                  key={`send-${String(morph.turn)}`}
                  type="submit"
                  className={cn(sendLook, "disabled:cursor-not-allowed disabled:opacity-40", morphs && "aira-morph-in")}
                  aria-label={answering ? airaCopy.answer : airaCopy.send}
                  disabled={waiting || reading || holding || (draft.trim() === "" && (answering || !carrying))}
                >
                  <span className="aira-morph-mark grid">
                    <EditorIcon name="up" size={16} />
                  </span>
                </PromptInputButton>
              )}
            </span>
          </span>
        </div>
      </PromptInput>
    </form>
  )
}
