import * as doom from "@airdesign/doom"
import { useEffect, useMemo, useState, type CSSProperties } from "react"
import { Button } from "@/components/ui/button"
import { BackArrowIcon } from "@/components/ui/line-icons"
import { CopyIconSwap } from "@/components/ui/copy-icon-swap"
import { pageToastWidth, settle, showFailed } from "@/components/ui/page-notice"
import { Toaster } from "@/components/ui/sonner"
import { templateCopy, templateFileCopy } from "@/copy/template-copy"
import { NotFoundPage } from "@/decks/not-found-page"
import { ProductLabel } from "@/decks/product-mark"
import { WatchedFilm } from "@/film-watch/watched-film"
import { cn } from "@/lib/class-names"
import type { LiveView } from "@/lib/doom-slice"
import { useWidth } from "@/lib/use-width"
import {
  authorName,
  avatarTone,
  initialOf,
  templateAssets,
  templateMarker,
  type AssetUrl,
  type TemplateAuthor,
} from "@/templates/listed-template"
import { readCreator, readPublished, readTemplate, startFromTemplate } from "@/templates/template-request"
import { templatePaths } from "@/templates/template-routes"
import { TemplateSlideFrame } from "@/templates/template-slide-frame"
import { useCopiedLink } from "@/templates/use-copied-link"

const pressFeedback =
  "motion-safe:transition-[transform,background-color,color,box-shadow] motion-safe:duration-150 motion-safe:ease-out enabled:active:scale-[0.96]"

export type PreviewedTemplate = {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly tags: readonly string[]
  readonly author: TemplateAuthor
  readonly authorTemplates: number | undefined
  readonly styleName: string
  readonly uses: number
  readonly doom: doom.Doom
  readonly assetUrl?: AssetUrl
}

function TemplateFilm({ view, assetUrl }: { readonly view: doom.Doom; readonly assetUrl: AssetUrl | undefined }) {
  const client = useMemo<LiveView>(() => ({ view: () => view, subscribe: () => () => undefined }), [view])
  const { size } = doom.deckOf(view)
  const ratio = size.w / size.h
  const [width, setHost] = useWidth()
  return (
    <div
      ref={setHost}
      className="w-[min(100%,calc((100cqh-3.25rem)*var(--page-ratio)))] max-md:w-[min(100%,calc(100%*var(--page-ratio)))]"
      style={{ "--page-ratio": String(ratio) } as CSSProperties}
    >
      <WatchedFilm client={client} from={{ urlOf: (asset) => assetUrl?.(asset) }} width={width} ratio={ratio} />
    </div>
  )
}

export function TemplatePreview({
  template,
  backHref,
  creatorHref,
  link,
  using,
  onUse,
}: {
  readonly template: PreviewedTemplate
  readonly backHref: string
  readonly creatorHref: string
  readonly link: string
  readonly using: boolean
  readonly onUse: () => void
}) {
  const [selected, setSelected] = useState(0)
  const { copied, copy } = useCopiedLink()

  const product = doom.deckProduct(template.doom)
  const marked = templateMarker([product])(product)
  const slides = doom.slidesOf(template.doom).map((slide) => slide.id)
  const currentSlide = slides[selected] ?? slides[0]
  const { theme, size } = doom.deckOf(template.doom)
  const filmShare = Math.min(1, (0.75 * size.w) / size.h)
  const paletteSwatches = [
    theme.colors.text,
    theme.colors.accent1,
    theme.colors.accent2,
    theme.colors.accent3,
    theme.colors.background,
  ]
  const creator = authorName(template.author)

  return (
    <div
      className="flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground max-md:h-auto max-md:min-h-dvh max-md:overflow-visible"
      data-template-preview={template.id}
    >
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-white px-6 max-md:sticky max-md:top-0 max-md:z-10 max-md:px-4">
        <div className="flex min-w-0 items-center gap-2 text-[length:var(--type-dense)]">
          <a
            href={backHref}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-muted-foreground hover:bg-canvas hover:text-foreground"
          >
            <BackArrowIcon className="size-3.5" />
            <span>{templateCopy.backToCommunity}</span>
          </a>
          <span className="text-faint max-md:hidden" aria-hidden="true">
            /
          </span>
          <span className="truncate font-medium text-foreground max-md:hidden">{template.name}</span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" variant="outline-field" size="dense-copy" onClick={() => copy(link)}>
            <CopyIconSwap copied={copied} positiveCheck />
            <span>{copied ? templateCopy.linkCopied : templateCopy.copyLink}</span>
          </Button>
          <Button
            type="button"
            variant="signature"
            size="dense"
            className={cn("active:translate-y-0", pressFeedback)}
            disabled={using}
            onClick={onUse}
          >
            {using ? templateFileCopy[product].using : templateCopy.useTemplate}
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <main className="flex min-w-0 flex-1 flex-col items-center justify-between bg-canvas px-12 py-8 max-md:flex-none max-md:px-4 max-md:py-5">
          <div className="flex w-full max-w-224 flex-1 items-center justify-center md:[container-type:size] max-md:flex-none">
            {product === "motion" ? (
              <TemplateFilm view={template.doom} assetUrl={template.assetUrl} />
            ) : currentSlide === undefined ? null : (
              <TemplateSlideFrame
                view={template.doom}
                slide={currentSlide}
                rounded="rounded-[var(--shape-card)]"
                assetUrl={template.assetUrl}
                className="w-[min(100%,calc(100cqh*var(--page-ratio)))] max-md:w-[min(100%,calc(100%*var(--page-ratio)))] shadow-[0_0_0_1px_var(--black-7),0_14px_34px_-8px_var(--black-12),0_2px_6px_-1px_var(--black-5)]"
              />
            )}
          </div>

          {product === "motion" ? null : (
            <div
              role="listbox"
              aria-label={templateFileCopy[product].unitsLabel}
              className={cn(
                "mt-6 grid w-full max-w-224 auto-cols-[calc((100%-var(--spacing)*15)/7*var(--film-share))] grid-flow-col gap-2.5 overflow-x-auto overscroll-x-contain p-0.5 pb-1 max-md:mt-4 max-md:auto-cols-[calc((100%-var(--spacing)*7.5)/4*var(--film-share))]",
                size.h >= size.w && "[justify-content:safe_center]",
              )}
              style={{ "--film-share": filmShare } as CSSProperties}
            >
              {slides.map((slideId, index) => {
                const active = index === selected
                return (
                  <Button
                    key={slideId}
                    type="button"
                    variant="film-option"
                    size="film"
                    role="option"
                    aria-selected={active}
                    onClick={() => setSelected(index)}
                  >
                    <TemplateSlideFrame
                      view={template.doom}
                      slide={slideId}
                      rounded="rounded-[var(--shape-control)]"
                      assetUrl={template.assetUrl}
                    />
                  </Button>
                )
              })}
            </div>
          )}
        </main>

        <aside className="flex w-84 shrink-0 flex-col gap-6 overflow-y-auto overscroll-contain border-l border-line bg-white px-6 py-7 max-md:w-full max-md:overflow-visible max-md:border-t max-md:border-l-0 max-md:px-4 max-md:py-6">
          <div>
            <h1 className="text-balance text-[length:var(--type-title)] leading-7 font-medium tracking-page-title text-foreground">
              {template.name}
            </h1>
            {marked && (
              <div className="mt-1.5">
                <ProductLabel product={marked} />
              </div>
            )}
            {template.description === "" ? null : (
              <p className="mt-2.5 text-pretty text-[length:var(--type-dense)] leading-[var(--leading-body)] text-muted-foreground">
                {template.description}
              </p>
            )}
          </div>

          <a
            href={creatorHref}
            className="flex items-center gap-3 rounded-xl border border-transparent bg-canvas p-3 transition-[background-color,box-shadow] duration-150 ease-out hover:bg-white hover:shadow-[0_0_0_1px_var(--black-7),0_2px_8px_0_var(--black-5)]"
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full text-[length:var(--type-body)] font-semibold text-white outline-1 -outline-offset-1 outline-black/8",
                avatarTone(template.author.handle),
              )}
            >
              {initialOf(creator)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-1.5">
                <p className="truncate text-[length:var(--type-dense)] leading-4.5 font-medium text-foreground">
                  {creator}
                </p>
                <span className="shrink-0 text-[length:var(--type-caption)] text-muted-foreground">
                  @{template.author.handle}
                </span>
              </div>
              {template.authorTemplates === undefined ? null : (
                <p className="truncate text-[length:var(--type-caption)] leading-4 text-muted-foreground tabular-nums">
                  {templateCopy.templatesCount(template.authorTemplates)}
                </p>
              )}
            </div>
          </a>

          <dl className="flex flex-col gap-2.5 border-y border-line py-4 text-[length:var(--type-dense)]">
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">{templateFileCopy[product].unitsLabel}</dt>
              <dd className="font-medium text-foreground tabular-nums">{slides.length}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">{templateCopy.usedLabel}</dt>
              <dd className="font-medium text-foreground tabular-nums">{templateCopy.usedTimes(template.uses)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">{templateCopy.styleLabel}</dt>
              <dd className="font-medium text-foreground">{template.styleName}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">{templateCopy.fontsLabel}</dt>
              <dd className="font-medium text-foreground">
                {templateCopy.fontPair(theme.fonts.heading, theme.fonts.body)}
              </dd>
            </div>
          </dl>

          <div>
            <p className="text-[length:var(--type-caption)] font-medium text-muted-foreground">
              {templateCopy.colorsLabel}
            </p>
            <div className="mt-2 flex items-center gap-2">
              {paletteSwatches.map((hex, index) => (
                <span
                  key={`${hex}-${String(index)}`}
                  title={hex}
                  className="size-6 rounded-[var(--shape-control)] outline-1 -outline-offset-1 outline-black/12"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {template.tags.length === 0 ? null : (
            <div className="flex flex-wrap gap-1.5">
              {template.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[length:var(--type-caption)] text-quiet"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

async function loadPreviewed(id: string): Promise<PreviewedTemplate | undefined> {
  const [summary, fold] = await Promise.all([readTemplate(id), readPublished(id)])
  if (summary === undefined || fold === undefined) return undefined
  const creator = await readCreator(summary.author.handle)
  return {
    id,
    name: summary.name,
    description: summary.description,
    tags: summary.tags,
    author: summary.author,
    authorTemplates: creator?.creator.templates,
    styleName: summary.themeSummary.style ?? templateCopy.customStyle,
    uses: summary.useCount,
    doom: fold,
    assetUrl: templateAssets(id),
  }
}

const useFailedKey = "use-template"

export function TemplatePreviewPage({
  id,
  navigate,
}: {
  readonly id: string
  readonly navigate: (path: string) => void
}) {
  const [template, setTemplate] = useState<PreviewedTemplate | "loading" | "missing">("loading")
  const [using, setUsing] = useState(false)
  useEffect(() => {
    let live = true
    void loadPreviewed(id).then((loaded) => {
      if (live) setTemplate(loaded ?? "missing")
    })
    return () => {
      live = false
    }
  }, [id])
  if (template === "missing") return <NotFoundPage kind="address" />
  if (template === "loading") return <div className="h-dvh w-full bg-background" data-template-preview-loading />
  const use = () => {
    settle(useFailedKey)
    setUsing(true)
    void startFromTemplate(id, template.name).then((deck) => {
      if (deck !== undefined) {
        navigate(templatePaths.deck(deck))
        return
      }
      setUsing(false)
      showFailed(useFailedKey, templateFileCopy[doom.deckProduct(template.doom)].useFailed, use)
    })
  }
  return (
    <>
      <TemplatePreview
        template={template}
        backHref={templatePaths.community}
        creatorHref={templatePaths.creator(template.author.handle)}
        link={`${window.location.origin}${templatePaths.template(id)}`}
        using={using}
        onUse={use}
      />
      <Toaster position="top-center" offset={12} style={{ "--width": pageToastWidth } as CSSProperties} />
    </>
  )
}
