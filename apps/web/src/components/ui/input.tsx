import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/class-names"

const inputSlots = {
  default: "input",
  embedded: "input-embedded",
  "deck-search": "input",
  "editable-label": "editable-label",
  invite: "input",
  field: "input-embedded",
  inline: "input-embedded",
  tag: "input-embedded",
} as const

const defaultLook =
  "h-8 w-full min-w-0 rounded-lg bg-transparent px-2.5 py-1 text-base transition-colors file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80"

const inputLooks = {
  default: defaultLook,
  invite: cn(defaultLook, "h-9 bg-white text-[length:var(--type-dense)]"),
  "deck-search":
    "h-11 w-full min-w-0 rounded-[var(--shape-card)] bg-canvas py-1 pr-2.5 pl-10 text-base placeholder:text-muted-foreground",
  embedded: "min-w-0 bg-transparent outline-none placeholder:text-quiet",
  "editable-label":
    "h-8 w-full min-w-0 rounded-md border-0 bg-background px-1.5 font-medium text-foreground shadow-[0_0_0_1px_var(--field-edge)] outline-none",
  field:
    "h-9 rounded-lg bg-white px-3 text-[length:var(--type-dense)] leading-ui-tight text-foreground shadow-[0_0_0_1px_var(--field-edge)]",
  inline:
    "rounded-md bg-transparent px-1.5 py-0.5 text-[length:var(--type-dense)] leading-4.5 font-medium text-foreground outline-none transition-colors duration-150 hover:bg-canvas/80 focus-visible:bg-canvas",
  tag: "h-5 rounded-full bg-canvas px-2.5 text-[length:var(--type-caption)] leading-4 text-foreground outline-none",
} as const

function Input({
  className,
  type,
  variant = "default",
  ...props
}: React.ComponentProps<"input"> & { variant?: keyof typeof inputLooks }) {
  return (
    <InputPrimitive
      {...props}
      type={type}
      data-slot={inputSlots[variant]}
      className={cn(inputLooks[variant], className)}
    />
  )
}

export { Input }
