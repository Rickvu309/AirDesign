import { crashStackLimit, scrubbedText, type CrashReport } from "@airdesign/catalog"
import { lazy, useEffect, useRef, type ComponentType } from "react"
import { Button } from "@/components/ui/button"
import { pageLoadCopy } from "@/copy/page-load-copy"
import { productCopy } from "@/copy/product-copy"
import { browserRecovery, recovered, type Recovery } from "@/lib/page-load"
import { sendCrash } from "./crash-report"

export function PageLoadFailed({ onReload = () => window.location.reload() }: { readonly onReload?: () => void }) {
  const reload = useRef<HTMLButtonElement>(null)
  useEffect(() => reload.current?.focus(), [])
  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-background px-4 text-center"
      data-page-load-failed
    >
      <p
        className="max-w-120 text-balance text-[length:var(--type-body)] leading-[var(--leading-body)] text-foreground"
        role="alert"
      >
        {pageLoadCopy.failed}
      </p>
      <Button ref={reload} size="lg" onClick={onReload}>
        {productCopy.reload}
      </Button>
    </main>
  )
}

export const loadFailedReport = (error: unknown): CrashReport => ({
  type: "PageLoadFailed",
  stack: scrubbedText(error instanceof Error ? error.message : "").slice(0, crashStackLimit),
  handled: true,
})

const reported = browserRecovery((error) => sendCrash(loadFailedReport(error)))

export function lazyPage<Props extends object>(
  load: () => Promise<ComponentType<Props>>,
  recovery: Recovery = reported,
) {
  return lazy(async () => ({ default: (await recovered(load, recovery)) ?? (PageLoadFailed as ComponentType<Props>) }))
}
