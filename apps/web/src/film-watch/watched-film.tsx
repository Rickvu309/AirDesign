import { lazy, Suspense, type ComponentType } from "react"
import { Button } from "@/components/ui/button"
import { pageLoadCopy } from "@/copy/page-load-copy"
import { productCopy } from "@/copy/product-copy"
import { browserRecovery, recovered } from "@/lib/page-load"
import type { WatchProps } from "./film-watch"

const Lost: ComponentType<WatchProps> = ({ width, ratio }) => (
  <div
    className="flex flex-col items-center justify-center gap-4 bg-canvas px-6 text-center"
    style={{ width, minHeight: width / ratio }}
  >
    <p role="alert" className="text-balance">
      {pageLoadCopy.failed}
    </p>
    <Button type="button" variant="outline" onClick={() => window.location.reload()}>
      {productCopy.reload}
    </Button>
  </div>
)

const reported = browserRecovery((error) => window.reportError(error))

const FilmWatch = lazy(async () => ({
  default: (await recovered(() => import("./film-watch").then((module) => module.FilmWatch), reported)) ?? Lost,
}))

export function WatchedFilm(props: WatchProps) {
  const { width, ratio } = props
  if (width <= 0) return null
  return (
    <Suspense fallback={<div aria-busy="true" style={{ width, height: width / ratio + 52 }} />}>
      <FilmWatch {...props} />
    </Suspense>
  )
}
