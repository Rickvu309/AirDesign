import { productDefaults, type ExportFormat } from "@airdesign/catalog"
import { FileText, Image, Presentation } from "lucide-react"
import { useId, type FormEvent, type ReactNode, type RefObject } from "react"
import { Button } from "@/components/ui/button"
import { exportCopy, exportFileCopy } from "@/copy/export-copy"
import { templateCopy } from "@/copy/template-copy"
import { choiceProblem, problemOn, type ExportChoice, type SlideChoice } from "@/export/export-choice"
import type { ExportProgress } from "@/export/slide-pngs"
import { Input } from "@/components/ui/input"
import { useOpenProduct } from "@/lib/open-product"

const exportFormats: readonly {
  readonly id: ExportFormat
  readonly label: string
  readonly icon: typeof FileText
}[] = [
  { id: "pdf", label: "PDF", icon: FileText },
  { id: "png", label: "PNG", icon: Image },
  { id: "pptx", label: "PPTX", icon: Presentation },
]

function OptionRow({ label, labelId, children }: { label: string; labelId: string; children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center">
      <span
        id={labelId}
        className="w-22 shrink-0 text-[length:var(--type-dense)] leading-ui-tight text-muted-foreground"
      >
        {label}
      </span>
      <div className="ml-4 flex min-w-0 flex-1 items-center gap-2">{children}</div>
    </div>
  )
}

function SlideNumber({
  label,
  value,
  count,
  invalid,
  problemId,
  disabled,
  onValue,
}: {
  label: string
  value: string
  count: number
  invalid: boolean
  problemId: string
  disabled: boolean
  onValue: (value: string) => void
}) {
  return (
    <Input
      variant="field"
      type="number"
      inputMode="numeric"
      min={1}
      max={count}
      aria-label={label}
      aria-invalid={invalid}
      aria-describedby={invalid ? problemId : undefined}
      disabled={disabled}
      value={value}
      onChange={(event) => onValue(event.target.value)}
      className="w-20"
    />
  )
}

export function ExportForm({
  choice,
  count,
  skipped,
  exporting,
  progress,
  primaryButton,
  onChoice,
  onExport,
  onClose,
}: {
  readonly choice: ExportChoice
  readonly count: number
  readonly skipped: readonly boolean[]
  readonly exporting: boolean
  readonly progress?: ExportProgress
  readonly primaryButton: RefObject<HTMLButtonElement | null>
  readonly onChoice: (choice: ExportChoice) => void
  readonly onExport: () => void
  readonly onClose: () => void
}) {
  const product = useOpenProduct()
  const slidesId = useId()
  const rangeId = useId()
  const formatId = useId()
  const problemId = useId()
  const offered = exportFormats.filter(({ id }) => productDefaults[product].outputs.includes(id))
  const problem = choiceProblem(product, choice, count, skipped)
  const blamed = problemOn(choice, count, skipped)
  const submitExport = (event: FormEvent) => {
    event.preventDefault()
    if (problem === null && !exporting) onExport()
  }
  const actionLabel = exporting
    ? progress !== undefined && progress.total > 1
      ? exportCopy.exportingProgress(progress.done, progress.total)
      : exportCopy.exporting
    : exportCopy.action
  return (
    <form onSubmit={submitExport}>
      <div className="flex flex-col gap-4 px-5 py-5">
        <OptionRow label={exportFileCopy[product].slides} labelId={slidesId}>
          <div
            role="radiogroup"
            aria-labelledby={slidesId}
            aria-invalid={blamed === "slides"}
            aria-describedby={blamed === "slides" ? problemId : undefined}
            className="grid w-full grid-cols-3 gap-1 rounded-[var(--shape-card)] bg-canvas p-1"
          >
            {(
              [
                { id: "all", label: templateCopy.exportAllSlides(count) },
                { id: "current", label: templateCopy.exportCurrentSlide },
                { id: "range", label: templateCopy.exportRangeSlides },
              ] as readonly { readonly id: SlideChoice; readonly label: string }[]
            ).map(({ id, label }) => {
              const selected = choice.slides === id
              return (
                <Button
                  key={id}
                  variant="choice"
                  size="choice"
                  role="radio"
                  aria-checked={selected}
                  disabled={exporting}
                  data-export-slides={id}
                  onClick={() => onChoice({ ...choice, slides: id })}
                >
                  {label}
                </Button>
              )
            })}
          </div>
        </OptionRow>
        {choice.slides === "range" ? (
          <OptionRow label={exportCopy.range} labelId={rangeId}>
            <SlideNumber
              label={exportFileCopy[product].from}
              value={choice.from}
              count={count}
              invalid={blamed === "range"}
              problemId={problemId}
              disabled={exporting}
              onValue={(from) => onChoice({ ...choice, from })}
            />
            <span className="text-[length:var(--type-dense)] text-muted-foreground" aria-hidden="true">
              –
            </span>
            <SlideNumber
              label={exportFileCopy[product].to}
              value={choice.to}
              count={count}
              invalid={blamed === "range"}
              problemId={problemId}
              disabled={exporting}
              onValue={(to) => onChoice({ ...choice, to })}
            />
          </OptionRow>
        ) : null}
        {choice.slides === "range" || problem !== null ? (
          <div className="-mt-2 min-h-[1lh] pl-26 text-[length:var(--type-dense)] leading-ui-tight text-danger-text">
            {problem === null ? null : (
              <p id={problemId} role="alert">
                {problem}
              </p>
            )}
          </div>
        ) : null}

        <OptionRow label={templateCopy.exportFormat} labelId={formatId}>
          <div
            role="radiogroup"
            aria-labelledby={formatId}
            className="grid w-full auto-cols-fr grid-flow-col gap-1 rounded-[var(--shape-card)] bg-canvas p-1"
          >
            {offered.map(({ id, label, icon: Icon }) => (
              <Button
                key={id}
                variant="choice"
                size="choice"
                role="radio"
                aria-checked={choice.format === id}
                disabled={exporting}
                data-export-format={id}
                onClick={() => onChoice({ ...choice, format: id })}
              >
                <Icon className="size-3.5 shrink-0 text-primary-strong" aria-hidden="true" />
                <span>{label}</span>
              </Button>
            ))}
          </div>
        </OptionRow>
      </div>
      <div className="flex h-15 items-center justify-end gap-2 border-t border-line px-5">
        {exporting ? (
          <Button type="button" variant="outline" size="dense-dialog" onClick={onClose}>
            {exportCopy.cancel}
          </Button>
        ) : null}
        <Button
          ref={primaryButton}
          type="submit"
          focusableWhenDisabled
          variant="signature"
          size="dialog-press"
          disabled={exporting || problem !== null}
          data-invalid={problem === null ? undefined : true}
          {...(problem === null ? {} : { "aria-describedby": problemId })}
          aria-live={exporting ? "polite" : undefined}
          className="min-w-22"
        >
          <span className="tabular-nums">{actionLabel}</span>
        </Button>
      </div>
    </form>
  )
}
