import { limits } from "@airdesign/doom"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { slideListCopy } from "@/copy/slide-list-copy"
import { SlideMenu } from "../slide-list/index"
import type { EditorStrip } from "../slide-list/index"
import type { GridMenu, useGridSlideActions } from "./use-grid-slide-actions"
import { useOpenProduct } from "@/lib/open-product"

export function GridSlideMenu({
  menu,
  actions,
  strip,
  count,
  onOpen,
}: {
  readonly menu: GridMenu
  readonly actions: ReturnType<typeof useGridSlideActions>
  readonly strip: EditorStrip
  readonly count: number
  readonly onOpen: (index: number) => void
}) {
  const product = useOpenProduct()
  const { onSkip } = strip
  return (
    <SlideMenu
      open
      anchor={menu.anchor}
      pointer={menu.pointer}
      index={menu.index}
      count={count}
      onOpenChange={(next, keyboard) => {
        if (!next) actions.closeMenu(keyboard)
      }}
      onChoose={(change) => actions.act(change, menu.index)}
      skipped={strip.skipped[menu.index] === true}
      onSkip={onSkip === undefined ? undefined : (skipped) => onSkip(actions.menuHeld, skipped)}
      set={actions.menuSet}
      onOpen={() => onOpen(menu.index)}
    >
      {(["same", "new"] as const).map((side) => (
        <DropdownMenuItem
          key={side}
          disabled={actions.full}
          aria-description={actions.full ? slideListCopy[product].slideLimit(limits.slides) : undefined}
          variant="editor"
          className="gap-5.5"
          onClick={() => actions.add(menu.index, side)}
        >
          {side === "same" ? slideListCopy[product].addAfterMenu : slideListCopy[product].addBelowMenu}
        </DropdownMenuItem>
      ))}
      <DropdownMenuItem
        disabled={!actions.canMoveBelow}
        variant="editor"
        className="gap-5.5"
        onClick={actions.moveBelow}
      >
        {slideListCopy[product].moveBelowMenu}
      </DropdownMenuItem>
    </SlideMenu>
  )
}
