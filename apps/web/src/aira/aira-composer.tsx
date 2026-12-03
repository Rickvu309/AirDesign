import { airaTextCap } from "@airdesign/catalog"
import { AiraTargetChip } from "@/aira/aira-target-chip"
import type { AiraTarget } from "@/aira/aira-target"
import { useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react"
import { Paperclip } from "lucide-react"
import { PromptInput, PromptInputButton, PromptInputTextarea } from "@/components/ai-elements/prompt-input"
import { airaCopy } from "@/copy/aira-copy"
import { surfaceShadow } from "@/components/ui/shadows"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import { composing } from "@/lib/composing"
import { attachmentAccept, type AttachmentDetails } from "@/aira/aira-attachments"
import { AiraFileChips } from "@/aira/aira-file-chips"

const buttonRing = "outline-hidden"
const fileStatus = "px-3 pt-2 text-xs leading-snug"

export function AiraComposer({
  plan,
  target,
  onRemoveTarget,
  answering,
  draft,
  working,
  blocked,
  field,
  files,
  reading,
  fileError,
  dropping,
  onFiles,
  onRemove,
  onDraft,
  onSend,
  onStop,
  onFocusChange,
}: {
  plan: ReactNode
  target: AiraTarget | undefined
  onRemoveTarget: () => void
  answering: boolean
  draft: string
  working: boolean
  blocked: string | undefined
  field: RefObject<HTMLTextAreaElement | null>
  files: readonly AttachmentDetails[]
  reading: boolean
  fileError: string | undefined
  dropping: boolean
  onFiles: (files: readonly File[]) => void
  onRemove: (index: number) => void
  onDraft: (text: string) => void
  onSend: () => void
  onStop: () => void
  onFocusChange: (focused: boolean) => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const waiting = blocked !== undefined
  const hint = blocked ?? (answering ? airaCopy.answerAira : working ? airaCopy.addToRequest : airaCopy.askAira)
  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (composing(event) || event.key !== "Enter" || event.shiftKey) return
    event.preventDefault()
    onSend()
  }
  return (
    <form
      className="flex shrink-0 flex-col px-3 pb-3"
      onSubmit={(event) => {
        event.preventDefault()
        onSend()
      }}
    >
      <PromptInput
        data-waiting={waiting}
        className={cn("flex-col", dropping && "outline-2 outline-[var(--field-edge)]")}
      >
        {plan}
        <AiraFileChips files={files} className="px-2 pt-2" onRemove={onRemove} disabled={reading} />
        <div
          aria-live="assertive"
          aria-atomic="true"
          className={cn(fileError === undefined ? "sr-only" : fileStatus, "text-foreground")}
        >
          {fileError}
        </div>
        {reading ? (
          <div role="status" className={cn(fileStatus, "text-quiet")}>
            {airaCopy.readingFiles}
          </div>
        ) : null}
        {target === undefined ? null : (
          <div className="min-h-9 px-3 pt-2">
            {answering ? null : <AiraTargetChip target={target} onRemove={onRemoveTarget} />}
          </div>
        )}
        <div
          className={cn("flex min-h-12 cursor-text items-end gap-2 py-2 pr-2 pl-3", waiting && "cursor-not-allowed")}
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
            className="py-1.5 outline-hidden placeholder:text-muted-foreground"
            onChange={(event) => onDraft(event.target.value)}
            onKeyDown={onKey}
            onFocus={() => onFocusChange(true)}
            onBlur={(event) => {
              if (!event.currentTarget.disabled) onFocusChange(false)
            }}
          />
          <span className="grid h-8 shrink-0 grid-cols-[repeat(3,var(--space-32))] items-center gap-1">
            <input
              ref={picker}
              type="file"
              hidden
              multiple
              accept={attachmentAccept}
              aria-label={airaCopy.attachFiles}
              onChange={(event) => {
                onFiles(Array.from(event.currentTarget.files ?? []))
                event.currentTarget.value = ""
              }}
            />
            <PromptInputButton
              className="size-8 rounded-full text-quiet hover:bg-line hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              aria-label={airaCopy.attachFiles}
              title={airaCopy.attachFiles}
              disabled={waiting || working || reading}
              onClick={(event) => {
                event.stopPropagation()
                picker.current?.click()
              }}
            >
              <Paperclip size={16} aria-hidden="true" />
            </PromptInputButton>
            {!working || answering ? (
              <PromptInputButton
                type="submit"
                className={cn(
                  "col-start-2 size-8 rounded-full bg-white text-foreground disabled:cursor-not-allowed disabled:opacity-40",
                  surfaceShadow,
                  buttonRing,
                )}
                aria-label={answering ? airaCopy.answer : airaCopy.send}
                disabled={waiting || reading || (draft.trim() === "" && (answering || files.length === 0))}
              >
                <EditorIcon name="up" size={16} />
              </PromptInputButton>
            ) : null}
            {working ? (
              <PromptInputButton
                className={cn("col-start-3 size-8 rounded-full", buttonRing)}
                aria-label="Stop"
                onClick={onStop}
              >
                <span className="grid size-7 place-items-center rounded-full bg-ink">
                  <span className="size-2.5 rounded-xs bg-white" />
                </span>
              </PromptInputButton>
            ) : null}
          </span>
        </div>
      </PromptInput>
    </form>
  )
}
