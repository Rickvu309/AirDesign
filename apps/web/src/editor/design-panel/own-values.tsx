import * as doom from "@airdesign/doom"
import { Fragment } from "react"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { EditorIcon } from "@/components/ui/editor-icons"
import { designCopy, designFileCopy } from "@/copy/design-copy"
import { useOpenProduct } from "@/lib/open-product"

const { ownValues } = designCopy

export function ownValueKinds(values: doom.DeckValues): readonly string[] {
  const held = new Set(Object.keys(values).map((name) => doom.categoryOf(name)?.name))
  return [...new Set(Object.entries(ownValues.kinds).flatMap(([category, kind]) => (held.has(category) ? [kind] : [])))]
}

export const clearedValues = (values: doom.DeckValues) =>
  Object.fromEntries(Object.keys(values).map((name) => [name, null]))

export function OwnValues(props: {
  readonly values: doom.DeckValues | undefined
  readonly disabled: boolean
  readonly onClear: () => void
}) {
  const product = useOpenProduct()
  const { values } = props
  if (values === undefined) return null
  return (
    <Collapsible render={<div />} data-own-values className="mt-1.5 flex flex-col">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-0.5">
          <span className="min-w-0 text-[length:var(--type-caption)] text-pretty text-quiet">
            {ownValues.summary(ownValueKinds(values))}
          </span>
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={designFileCopy[product].showOwnValues}
                className="group/own shrink-0"
              />
            }
          >
            <span className="text-faint [transition:transform_var(--ease-micro)] group-data-[panel-open]/own:rotate-90">
              <EditorIcon name="chevr" size={12} strokeWidth={2} />
            </span>
          </CollapsibleTrigger>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="panel-caption"
          disabled={props.disabled}
          aria-label={designFileCopy[product].clearOwnValues}
          className="-mr-1.5 shrink-0"
          onClick={props.onClear}
        >
          {ownValues.clear}
        </Button>
      </div>
      <CollapsibleContent>
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 pt-0.5 pb-1 text-[length:var(--type-caption)] text-quiet">
          {Object.entries(values).map(([name, value]) => (
            <Fragment key={name}>
              <dt className="truncate">{name}</dt>
              <dd className="text-right tabular-nums text-foreground">{ownValues.value(value)}</dd>
            </Fragment>
          ))}
        </dl>
      </CollapsibleContent>
    </Collapsible>
  )
}
