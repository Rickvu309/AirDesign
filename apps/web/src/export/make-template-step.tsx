import { productDefaults } from "@airdesign/catalog"
import { useId, useState, type RefObject } from "react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { exportCopy } from "@/copy/export-copy"
import { templateCopy, templateFileCopy } from "@/copy/template-copy"
import { useOpenProduct } from "@/lib/open-product"

export function MakeTemplateStep({
  primaryButton,
  onBack,
  onMakeTemplate,
}: {
  readonly primaryButton: RefObject<HTMLButtonElement | null>
  readonly onBack: () => void
  readonly onMakeTemplate: (options: { keepImages: boolean }) => void
}) {
  const product = useOpenProduct()
  const keepImagesId = useId()
  const [keepImages, setKeepImages] = useState<boolean>(productDefaults[product].templateImages)
  return (
    <div>
      <div className="flex flex-col gap-4 px-5 py-5">
        <div>
          <h3 className="text-balance text-[length:var(--type-section)] leading-5.5 font-semibold text-foreground">
            {templateFileCopy[product].shareHeading}
          </h3>
          <p className="mt-1.5 text-pretty text-[length:var(--type-dense)] leading-[1.5] text-muted-foreground">
            {templateFileCopy[product].shareBody}
          </p>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-xl bg-canvas px-4 py-3">
          <div className="min-w-0">
            <label
              htmlFor={keepImagesId}
              className="block text-[length:var(--type-dense)] leading-5 font-medium text-foreground"
            >
              {templateCopy.keepImagesLabel}
            </label>
            <p className="text-pretty text-[length:var(--type-caption)] leading-[1.4] text-muted-foreground">
              {templateCopy.keepImagesHint}
            </p>
          </div>
          <Switch id={keepImagesId} checked={keepImages} onCheckedChange={setKeepImages} />
        </div>
      </div>
      <div className="flex h-15 items-center justify-end gap-2 border-t border-line px-5">
        <Button type="button" variant="outline-field" size="dense-dialog" onClick={onBack}>
          {exportCopy.cancel}
        </Button>
        <Button
          ref={primaryButton}
          type="button"
          variant="signature"
          size="dialog-press"
          onClick={() => onMakeTemplate({ keepImages })}
        >
          {templateCopy.makeTemplate}
        </Button>
      </div>
    </div>
  )
}
