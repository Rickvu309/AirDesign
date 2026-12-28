import * as doom from "@airdesign/doom"
import { baseStyleOf, offeredStyles, styleOf } from "@airdesign/taste"
import { fontFamily } from "@airdesign/fonts"
import { fontsFor } from "@airdesign/render"
import { useEffect, useId } from "react"
import { Button } from "@/components/ui/button"
import { designCopy } from "@/copy/design-copy"
import { cn } from "@/lib/class-names"
import { useServedFaces } from "@/design/served-faces"
import { DesignSection } from "./design-sections"
import { OwnValues } from "./own-values"

const [house] = offeredStyles
const thumbnailAccents = ["accent1", "accent2", "accent3"] as const

function ThemeThumbnail({ theme }: { readonly theme: doom.Theme }) {
  const { colors, fonts, textStyles } = theme
  const heading = fonts.heading
  const weight = textStyles.title.weight
  const loader = typeof document === "undefined" ? undefined : fontsFor(document)
  useEffect(() => {
    void loader?.loadFace(heading, weight)
  }, [loader, heading, weight])
  const pending = loader !== undefined && !loader.faceReady(heading, weight)
  const servedFace = loader?.servedFaceFamily(heading, weight)
  const sampleFont = servedFace === undefined ? fontFamily(null) : `${JSON.stringify(servedFace)}, ${fontFamily(null)}`
  return (
    <span
      aria-hidden="true"
      data-fonts-pending={pending ? "" : undefined}
      className={cn(
        "flex aspect-video shrink-0 flex-col items-center justify-center overflow-hidden rounded-[var(--shape-control)] outline -outline-offset-1 outline-black/10 [font-synthesis:none] dark:outline-white/10",
        "w-12 gap-0.5 text-[length:var(--type-body)]",
        "leading-none",
      )}
      style={{ backgroundColor: colors.background }}
    >
      <span
        style={{
          color: colors.text,
          fontFamily: sampleFont,
          fontWeight: weight,
        }}
      >
        {designCopy.themeSample}
      </span>
      <span className="flex gap-0.5">
        {thumbnailAccents.map((accent) => (
          <span key={accent} className="h-1 w-2 rounded-full" style={{ backgroundColor: colors[accent] }} />
        ))}
      </span>
    </span>
  )
}

export function ThemePicker({
  theme,
  loading,
  onChoose,
  values,
  onClearValues,
}: {
  readonly theme: doom.Theme
  readonly loading: boolean
  readonly onChoose: (id: string) => void
  readonly values: doom.DeckValues | undefined
  readonly onClearValues: () => void
}) {
  useServedFaces()
  const madeFrom = (styleOf(theme) ?? baseStyleOf(theme))?.style
  const onHouse = madeFrom?.id === house?.id
  const name = madeFrom?.name ?? designCopy.customTheme
  const pendingId = useId()
  return (
    <DesignSection title={designCopy.theme}>
      <div data-theme-row="" className="flex min-h-9 items-center gap-2">
        <ThemeThumbnail theme={theme} />
        <span className="min-w-0 flex-1 truncate text-[length:var(--panel-control-size)]" title={name}>
          {name}
        </span>
        {onHouse || house === undefined ? null : (
          <Button
            type="button"
            variant="ghost"
            size="panel-caption"
            focusableWhenDisabled
            disabled={loading}
            aria-describedby={loading ? pendingId : undefined}
            onClick={() => onChoose(house.id)}
          >
            {designCopy.useTheme(house.name)}
          </Button>
        )}
      </div>
      <p id={pendingId} role="status" className="mt-1.5 text-xs text-muted-foreground empty:sr-only">
        {loading ? designCopy.themeBlocksPending : null}
      </p>
      <OwnValues values={values} disabled={loading} onClear={onClearValues} />
    </DesignSection>
  )
}
