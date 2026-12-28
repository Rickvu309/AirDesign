import * as doom from "@airdesign/doom"
import { useCallback } from "react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { EditorIcon } from "@/components/ui/editor-icons"
import { EditorMenuAction, EditorMenuContent } from "@/components/ui/editor-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { filmShapeCopy as words } from "@/copy/film-shape-copy"
import { useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { HeadRule, Island } from "../slide-list/index"
import { startAgain } from "./start-again"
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
type Shapes = { readonly shape: doom.FilmShape; readonly made: doom.FilmShape }
type Standing = "laid" | "small" | null

function standingOf(view: doom.Doom, slide: doom.NodeId, shape: doom.FilmShape): Standing {
  const layered = doom.propOf(view.nodes.get(slide), "timing") !== undefined
  if (layered && !doom.laidFor(view, slide, shape)) return "small"
  return doom.shapesIn(view).includes(shape) ? "laid" : null
}

function NotLaid({ shape, made, ask }: Shapes & Pick<Edits, "ask">) {
  return (
    <Popover>
      <PopoverTrigger render={<Button type="button" variant="quiet" size="sm" />}>{words.notLaid}</PopoverTrigger>
      <PopoverContent align="end" sideOffset={12} aria-label={words.notLaid} className="w-72">
        <div className="flex flex-col gap-2 p-1.5">
          <p className="text-[length:var(--type-dense)] text-pretty text-muted-foreground">
            {words.shrunk(shape, made)}
          </p>
          <div className="flex justify-end">
            <Button type="button" size="dense-dialog" onClick={() => ask(words.ask(shape))}>
              {words.askAira}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function More({ shape, made, onAgain }: Shapes & { readonly onAgain: () => void }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={<Button type="button" variant="view-switch" size="icon" aria-label={words.more(shape)} />}
      >
        <EditorIcon name="more" />
      </DropdownMenuTrigger>
      <EditorMenuContent side="bottom" align="end" sideOffset={12} className="w-max">
        <EditorMenuAction label={words.again(made)} onClick={onAgain} />
      </EditorMenuContent>
    </DropdownMenu>
  )
}

function InOther({
  client,
  shape,
  made,
  edits: { slide, ask, say },
}: Shapes & { readonly client: EditorClient; readonly edits: Edits & { readonly slide: doom.NodeId } }) {
  const standing = useDoomSlice(
    client,
    useCallback((view: doom.Doom) => standingOf(view, slide, shape), [slide, shape]),
  )
  if (standing === null) return null
  return (
    <>
      <HeadRule />
      {standing === "small" ? (
        <NotLaid shape={shape} made={made} ask={ask} />
      ) : (
        <More
          shape={shape}
          made={made}
          onAgain={() => {
            if (client.push(startAgain(client.view(), shape)).ok) say(words.begun(shape, made))
          }}
        />
      )}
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
        <InOther client={client} shape={other} made={made} edits={{ ...edits, slide: edits.slide }} />
      )}
    </Island>
  )
}
