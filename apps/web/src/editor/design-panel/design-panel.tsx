import { bakeFontState } from "@airdesign/render"
import { toast } from "@/components/ui/toast"
import * as doom from "@airdesign/doom"
import { readableAccent, style } from "@airdesign/taste"
import { sameSlideView, useDoomSlide } from "@airdesign/render"
import { memo, useCallback, useEffect, useMemo } from "react"
import { designCopy, designFileCopy } from "@/copy/design-copy"
import { editorCopy } from "@/copy/editor-copy"
import { panelOfMany, type PanelModel, type PanelPaint } from "@/design/panel"
import { panelSections } from "@/design/panel-order"
import { useServedFaces } from "@/design/served-faces"
import { shownName } from "@/design/color-choices"
import { DesignHead, ElementDesign } from "./design-sections"
import { ElementTitleActions } from "./element-title-actions"
import { SlideBackground } from "./slide-background"
import { PicturePreview } from "./picture-preview"
import { BrandColor } from "./brand-color"
import { pickPicture } from "./picture-picker"
import { RemoveAutoLayoutButton } from "./remove-auto-layout"
import { frameAction } from "./frame-action"
import { changeWrites, linkOf, type ChangeContext } from "./design-changes"
import { designShown } from "./design-shown"
import { storePicture, useShownPicture } from "../deck-session/index"
import { nodeModel } from "./design-model"
import { paintDesc } from "./design-model-fills"
import { pushLook, useDeckBlocks } from "../deck-session/index"
import { lazyPalette } from "./design-palette"
import { fillWrite, shownFill } from "./design-values"
import { SelectionColors } from "./selection-colors-section"
import { panelTitle } from "./panel-title"
import { ThemePicker } from "./design-theme-picker"
import { selectionBlock, type Selection } from "../deck-session/index"
import { HiddenLockedLayers } from "./hidden-locked"
import { clearedValues } from "./own-values"
import { geometryOf } from "@/editing/slide-geometry"
import { figureAbove } from "@/editing/figure-turn"
import { personAbove } from "../deck-session/index"
import { FaceRow } from "./face-row"
import { FigureRow } from "./figure-row"
import type { EditorClient } from "../deck-session/index"
import { sameIds, useDoomSlice } from "@/lib/doom-slice"
import type { CaretWords } from "../text/index"
import { PhotoEditList, photoOn } from "../photo-edit/index"
import { useOpenProduct } from "@/lib/open-product"

type Props = {
  readonly deck: string
  readonly client: EditorClient
  readonly slide: doom.NodeId
  readonly slideNumber: number
  readonly selection: Selection
  readonly onSelection: (selection: Selection) => void
  readonly words: CaretWords | null
  readonly onCrop: (id: doom.NodeId) => void
  readonly onLinkWords: (link: string | null) => void
}

function backgroundFill(held: PanelPaint): PanelPaint | null {
  if ("gradient" in held) return held
  return "image" in held ? { image: true } : null
}

function isImagePick(value: unknown): boolean {
  return typeof value === "object" && value !== null && "image" in value && value.image === true
}

type PanelView = {
  readonly view: doom.Doom
  readonly slides: readonly doom.NodeId[]
}

const panelView = (view: doom.Doom): PanelView => ({
  view,
  slides: doom.slidesOf(view).map((each) => each.id),
})

function usePanelView(client: EditorClient, slide: doom.NodeId): PanelView {
  const same = useCallback(
    (held: PanelView, next: PanelView) =>
      sameSlideView(held.view, next.view, slide) && sameIds(held.slides, next.slides),
    [slide],
  )
  return useDoomSlice(client, panelView, same)
}

export const DesignPanel = memo(function DesignPanel(props: Props) {
  const product = useOpenProduct()
  useServedFaces()
  const { deck, client, slide, selection, onSelection } = props
  const { view, slides } = usePanelView(client, slide)
  const blocks = useDeckBlocks(client)
  const ids = selection.ids.filter((id) => view.nodes.has(id))
  const selectionKey = ids.join(",")
  useEffect(() => () => designShown(client).set([]), [client, slide, selectionKey])
  const painted = useDoomSlide(view, slide, 1)
  const geometry = useMemo(() => geometryOf(painted.nodes ?? []), [painted.nodes])
  const theme = doom.deckOf(view).theme
  const palette = useMemo(() => lazyPalette(theme, client.view, product), [theme, client, product])
  const context: ChangeContext = { view, ids, geometry, size: doom.deckOf(view).size, slides }
  const replaceImage = (targets: readonly doom.NodeId[], file: Blob) => {
    void storePicture(deck, file).then((asset) => {
      if (asset === null) return
      const latest = client.view()
      client.push(
        targets.flatMap((node): doom.Write[] => {
          const next = fillWrite(doom.propOf(latest.nodes.get(node), "fills"), { image: asset })
          return next === undefined ? [] : [{ node, prop: "fills", value: next }]
        }),
      )
    })
  }
  const [only] = ids
  const action = only === undefined || ids.length !== 1 ? null : frameAction(view.nodes.get(only))
  const autoLayout = action === "unframe"
  const fonts = autoLayout && only !== undefined ? bakeFontState(document, view, only) : "ready"
  const pictured =
    only === undefined
      ? undefined
      : doom.propOf(view.nodes.get(only), "fills")?.findLast((paint) => paint.kind === "image")
  const shownPicture = useShownPicture(deck, pictured?.kind === "image" ? pictured.asset : undefined)
  if (ids.length === 0) {
    const background = doom.propOf(view.nodes.get(slide), "fills")
    const solid = shownFill(background)
    const held = "solid" in solid ? solid.solid : undefined
    const shownColor = held ?? { var: "background" as const }
    return (
      <div
        data-design-panel=""
        aria-label={editorCopy.designPanel}
        role="region"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto"
      >
        <DesignHead>{designFileCopy[product].slide(props.slideNumber)}</DesignHead>
        <HiddenLockedLayers view={view} slide={slide} push={client.push} />
        {panelSections("slide", [], product).map((section) => {
          if (section === "theme")
            return (
              <ThemePicker
                key={section}
                theme={theme}
                loading={blocks.loading}
                onChoose={(id) => {
                  const next = style(id)?.theme
                  if (next === undefined || blocks.held()) return
                  pushLook(client, { theme: next })
                }}
                values={doom.deckOf(view).values}
                onClearValues={() => {
                  const held = doom.deckOf(client.view()).values
                  if (held === undefined || blocks.held()) return
                  pushLook(client, { values: clearedValues(held) })
                }}
              />
            )
          if (section === "background")
            return (
              <SlideBackground
                key={section}
                paint={paintDesc}
                shown={{
                  background: {
                    css: doom.resolveColor(shownColor, theme),
                    name: shownName(shownColor, palette.templateColors),
                    value: shownColor,
                  },
                  fill: backgroundFill(solid),
                  templateColors: palette.templateColors,
                }}
                palette={palette}
                onDraft={(paint) => {
                  if (isImagePick(paint)) return
                  const next = fillWrite(background, paint)
                  if (next !== undefined) designShown(client).set([{ node: slide, prop: "fills", value: next }])
                }}
                onCancelDraft={() => designShown(client).set([])}
                onFill={(paint, options) => {
                  designShown(client).set([])
                  if (isImagePick(paint)) return pickPicture((file) => replaceImage([slide], file))
                  const next = fillWrite(background, paint)
                  if (next !== undefined)
                    client.push(
                      [{ node: slide, prop: "fills", value: next }],
                      options?.step === undefined ? undefined : { step: options.step },
                    )
                }}
              />
            )
          if (section === "selectionColors")
            return (
              <SelectionColors
                key={section}
                client={client}
                view={view}
                slide={slide}
                ids={[]}
                palette={palette}
                onSelection={onSelection}
              />
            )
          return null
        })}
      </div>
    )
  }
  const brandHex = ids.length === 1 ? shownPicture?.color : undefined
  const readable = brandHex === undefined ? undefined : readableAccent(brandHex, theme)
  const brand = readable === theme.colors.accent1.toLowerCase() ? undefined : readable
  const applyAccent = (accent: doom.Hex) => {
    if (!blocks.held()) pushLook(client, { colors: { accent1: accent } })
  }
  const words = ids.length === 1 && props.words?.node === only ? props.words : null
  const pictureAlpha = ids.length === 1 ? shownPicture?.alpha : undefined
  const models = ids.map((id) => nodeModel({ view, id, theme, slides, words, pictureAlpha }))
  const [first, ...rest] = models
  if (first === undefined) return null
  const model: PanelModel = rest.length === 0 ? first : panelOfMany([first, ...rest])
  const measure = painted.measure
  const selected = only === undefined ? undefined : view.nodes.get(only)
  const name = doom.propOf(selected, "name")
  const layerName = ids.length === 1 ? name || panelTitle(model) : undefined
  const figure = ids.length === 1 ? figureAbove(view, only) : undefined
  const person = ids.length === 1 ? personAbove(view, only) : undefined
  const removeLayout =
    action === "detach" && only !== undefined ? (
      <RemoveAutoLayoutButton
        detach
        reason={undefined}
        onRemove={() => client.push([{ node: only, prop: "origin", value: null }])}
      />
    ) : autoLayout && only !== undefined ? (
      <RemoveAutoLayoutButton
        reason={
          fonts === "pending" ? designCopy.layoutFontPending : measure === null ? designCopy.layoutMeasuring : undefined
        }
        onRemove={
          measure === null || fonts === "pending"
            ? undefined
            : () => {
                const fonts = bakeFontState(document, view, only)
                if (fonts === "failed") toast.refusal(designCopy.layoutFontFailed)
                if (fonts === "ready") client.push(doom.bakeLayout(view, only, measure))
              }
        }
      />
    ) : null
  const photo = photoOn(view, ids)
  const figureRow =
    figure === undefined ? null : <FigureRow client={client} view={view} block={figure} palette={palette} />
  const faceRow = person === undefined ? null : <FaceRow client={client} view={view} block={person} palette={palette} />
  return (
    <ElementDesign
      model={model}
      palette={palette}
      layerName={layerName}
      block={selectionBlock(view, ids)}
      onLayerName={
        only === undefined || ids.length !== 1
          ? undefined
          : (name) => client.push([{ node: only, prop: "name", value: name }])
      }
      picture={pictured?.kind === "image" ? <PicturePreview src={shownPicture?.url ?? null} /> : null}
      afterPicture={
        brand === undefined ? null : (
          <BrandColor color={brand} loading={blocks.loading} onApply={() => applyAccent(brand)} />
        )
      }
      titleActions={
        <ElementTitleActions onMatch={undefined} model={model} onReplace={(_node, file) => replaceImage(ids, file)} />
      }
      afterTitle={
        removeLayout === null && figureRow === null && faceRow === null && photo === undefined ? null : (
          <>
            {removeLayout}
            {figureRow}
            {faceRow}
            <PhotoEditList client={client} view={view} ids={ids} />
          </>
        )
      }
      selectionColors={
        <SelectionColors
          client={client}
          view={view}
          slide={slide}
          ids={ids}
          palette={palette}
          onSelection={onSelection}
        />
      }
      onDraft={(control, value) => {
        if (control.trait === "fills" && control.field === "paint" && isImagePick(value)) return
        if (control.trait === "link" && words !== null) return
        designShown(client).set(changeWrites(context, control, value))
      }}
      onCancelDraft={() => designShown(client).set([])}
      onChange={(control, value, options) => {
        designShown(client).set([])
        if (control.trait === "fills" && control.field === "paint" && isImagePick(value))
          return pickPicture((file) => replaceImage(ids, file))
        const link = control.trait === "link" && words !== null ? linkOf(value) : undefined
        if (link !== undefined) return props.onLinkWords(link)
        client.push(
          changeWrites(context, control, value),
          options?.step === undefined ? undefined : { step: options.step },
        )
        if (
          control.trait === "image" &&
          control.field === "mode" &&
          value === "crop" &&
          only !== undefined &&
          ids.length === 1
        )
          props.onCrop(only)
      }}
    />
  )
})
