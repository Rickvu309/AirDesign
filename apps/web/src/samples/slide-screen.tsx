import { DoomSlide } from "@airdesign/render"
import * as doom from "@airdesign/doom"
import { sampleAssetUrl as assetUrl } from "@/samples/sample-slides"

const slideWidth = 1280

export function SlideScreen({ grown }: { readonly grown: doom.Grown }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted p-8">
      <div className="overflow-hidden rounded-md shadow-card">
        <DoomSlide doom={grown.doom} slide={grown.slides[0]!} width={slideWidth} assetUrl={assetUrl} />
      </div>
    </main>
  )
}
