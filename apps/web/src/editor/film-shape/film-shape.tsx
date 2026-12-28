import * as doom from "@airdesign/doom"
import { useCallback } from "react"
import { layerLabel } from "@/aira/layer-label"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { filmShapeCopy as words } from "@/copy/film-shape-copy"
import { useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { HeadRule, Island } from "../slide-list/index"
import { type Differs, sameAgain, shotDiffers } from "./shape-differs"
import type { FilmShapeChoice } from "./use-film-shape"

const frames = { wide: [14, 8], tall: [8, 14], square: [11, 11] } as const
const offered = ["wide", "tall", "square"] as const

function Frame({ shape }: { readonly shape: doom.FilmShape }) {
  const [w, h] = frames[shape]
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="size-4">
      <rect x={8 - w / 2} y={8 - h / 2} width={w} height={h} rx="1.5" />
    </svg>
  )
}

type Edits = { readonly ask: (text: string) => void; readonly say: (text: string) => void }
type Told = { readonly laid: boolean | null; readonly differs: readonly (Differs & { readonly name: string })[] }

const nameOf = (view: doom.Doom, id: doom.NodeId) =>
  doom.propOf(view.nodes.get(id), "name")?.trim() || layerLabel(view, id)

const sameTold = (held: Told, next: Told) => held.laid === next.laid && doom.sameValue(held.differs, next.differs)

function Row({
  name,
  in: found,
  inside,
  made,
  onSame,
}: Told["differs"][number] & { readonly made: doom.FilmShape; readonly onSame: (row: HTMLElement | null) => void }) {
  return (
    <li className="flex items-center gap-3 py-1 text-[length:var(--type-dense)]">
      <span className="min-w-0 flex-1">
        <bdi className="block truncate text-foreground">{name}</bdi>
        <span className="block text-pretty text-muted-foreground">{words.differs(found, inside)}</span>
      </span>
      <Button
        type="button"
        variant="quiet"
        size="sm"
        onClick={({ currentTarget }) => onSame(currentTarget.closest("li"))}
        aria-label={words.sameFor(name, made)}
      >
        {words.same(made)}
      </Button>
    </li>
  )
}

function Different({
  client,
  shape,
  made,
  edits: { slide, ask, say },
}: {
  readonly client: EditorClient
  readonly shape: doom.FilmShape
  readonly made: doom.FilmShape
  readonly edits: Edits & { readonly slide: doom.NodeId }
}) {
  const select = useCallback(
    (view: doom.Doom): Told => ({
      laid: doom.propOf(view.nodes.get(slide), "timing") === undefined ? null : doom.laidFor(view, slide, shape),
      differs: shotDiffers(view, slide, shape).map((each) => ({
        ...each,
        name: each.node === slide ? words.shot : nameOf(view, each.node),
      })),
    }),
    [slide, shape],
  )
  const { laid, differs } = useDoomSlice(client, select, sameTold)
  const take = (each: Told["differs"][number], row: HTMLElement | null) => {
    const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector("button")
    if (!client.push(sameAgain(client.view(), each.node, shape)).ok) return
    say(words.nowSame(each.name, made))
    next?.focus()
  }
  if (laid === null) return null
  return (
    <>
      <HeadRule />
      <Popover>
        <PopoverTrigger render={<Button type="button" variant="quiet" size="sm" />}>
          <span className="tabular-nums">{laid ? words.count(differs.length) : words.notLaid}</span>
        </PopoverTrigger>
        <PopoverContent align="end" sideOffset={12} aria-label={words.title(shape)} className="w-84">
          <div className="flex flex-col gap-2 p-1.5">
            <p className="text-[length:var(--type-dense)] font-medium text-foreground">{words.title(shape)}</p>
            {laid ? (
              <ul className="scrollbar-calm -mr-1.5 flex max-h-80 flex-col gap-1 overflow-y-auto pr-1.5">
                {differs.map((each) => (
                  <Row key={each.node} {...each} made={made} onSame={(row) => take(each, row)} />
                ))}
              </ul>
            ) : (
              <>
                <p className="text-[length:var(--type-dense)] text-pretty text-muted-foreground">
                  {words.shrunk(shape, made)}
                </p>
                <div className="flex justify-end">
                  <Button type="button" size="dense-dialog" onClick={() => ask(words.ask(shape))}>
                    {words.askAira}
                  </Button>
                </div>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  )
}

export function FilmShapeControl({
  client,
  choice: { made, shape, other, offered: shown, choose },
  edits,
}: {
  readonly client: EditorClient
  readonly choice: FilmShapeChoice
  readonly edits?: Edits & { readonly slide: doom.NodeId | undefined }
}) {
  if (!shown) return null
  return (
    <Island>
      <div role="group" aria-label={words.label} className="flex items-center gap-0.5">
        {offered.map((each) => (
          <Button
            key={each}
            type="button"
            variant="view-switch"
            size="icon"
            aria-pressed={each === shape}
            aria-label={words.names[each]}
            title={words.names[each]}
            onClick={() => choose(each)}
          >
            <Frame shape={each} />
          </Button>
        ))}
      </div>
      {other === null || edits?.slide === undefined ? null : (
        <Different client={client} shape={other} made={made} edits={{ ...edits, slide: edits.slide }} />
      )}
    </Island>
  )
}
