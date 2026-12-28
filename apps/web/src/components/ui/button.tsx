import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/class-names"

const outline =
  "bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50"
const ghost =
  "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50"

const photoTool =
  "border-0 text-foreground transition-[background-color,color,opacity,scale] duration-150 ease-out hover:bg-line/60 active:not-aria-[haspopup]:translate-y-0 motion-safe:active:scale-[0.97] aria-disabled:opacity-40 aria-disabled:hover:bg-transparent aria-pressed:bg-pressed aria-pressed:text-pressed-foreground aria-pressed:hover:bg-pressed"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,opacity,transform] outline-none select-none active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:not-aria-busy:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary-strong text-primary-foreground hover:bg-strong-hover active:bg-strong-hover active:translate-y-0",
        signature:
          "border-0 bg-[image:var(--fill-signature)] text-primary-foreground shadow-[inset_0_1px_0_var(--white-35),0_2px_6px_var(--strong-20)] transition-[filter,transform] hover:brightness-[1.06] active:brightness-[0.94] aria-expanded:brightness-[0.94] data-invalid:opacity-50",
        outline: cn("border-border", outline),
        "outline-toggle": cn(
          "border-border aria-pressed:border-primary aria-pressed:bg-blue-tint aria-pressed:text-primary-strong",
          outline,
        ),
        "list-row":
          "text-start text-[length:var(--type-dense)] font-normal whitespace-normal hover:bg-canvas active:not-aria-[haspopup]:translate-y-0 disabled:not-aria-busy:opacity-100 aria-current:bg-blue-tint",
        "outline-field": cn("border-field-edge", outline),
        "panel-outline": cn("border-border font-normal aria-disabled:opacity-50", outline),
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary-hover aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        "panel-action":
          "p-0 text-[var(--panel-icon)] hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground active:translate-y-0 dark:hover:bg-muted/50",
        "panel-segment":
          "h-[var(--control-dense)] gap-1.5 rounded-[var(--panel-segment-radius)] p-0 text-xs font-normal text-quiet hover:bg-transparent hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground active:translate-y-0 aria-pressed:bg-white aria-pressed:font-medium aria-pressed:text-foreground aria-pressed:shadow-[inset_0_0_0_1px_var(--panel-edge)] aria-pressed:hover:bg-white aria-pressed:data-inherited:text-quiet",
        "picker-icon": "border-0 p-0 text-quiet active:translate-y-0",
        "picker-swatch":
          "aspect-square w-full rounded-md border-0 p-0 active:translate-y-0 data-edged:shadow-[0px_0px_0px_1px_var(--field-edge)] aria-pressed:shadow-[0_0_0_2px_var(--background),0_0_0_4px_var(--ring)]",
        dismiss:
          "text-muted-foreground transition-colors duration-150 hover:bg-canvas hover:text-foreground active:translate-y-0",
        "ghost-line":
          "text-muted-foreground hover:bg-line hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        ghost,
        usage: cn(ghost, "rounded-[var(--shape-control)] outline-hidden active:translate-y-0 data-popup-open:bg-line"),
        "panel-choice": "rounded-[var(--shape-control)] bg-line/60 hover:bg-line",
        stage: cn(
          ghost,
          "text-[var(--white-80)] hover:bg-[var(--stage-hover)] hover:text-[var(--background)] active:translate-y-0",
        ),
        destructive:
          "bg-destructive/10 text-danger-text hover:bg-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30",
        "destructive-solid":
          "border-0 bg-danger-solid text-white shadow-[inset_0_0_0_1px_var(--danger-edge)] hover:bg-danger-solid",
        link: "text-primary-strong underline-offset-4 hover:underline",
        "view-switch":
          "rounded-md text-quiet hover:bg-muted hover:text-foreground active:translate-y-0 aria-pressed:bg-line aria-pressed:text-foreground aria-pressed:hover:bg-line",
        "panel-tab":
          "rounded-[var(--shape-control)] text-quiet hover:text-foreground active:translate-y-0 aria-pressed:bg-white aria-pressed:text-foreground aria-pressed:shadow-[0px_1px_2px_var(--black-10)]",
        "slide-thumb": "rounded-[var(--shape-card)] hover:bg-black/4 active:translate-y-0",
        "slide-preview":
          "overflow-hidden rounded-[var(--shape-control)] border-line bg-background hover:border-muted-foreground active:translate-y-0 aria-[current=step]:border-primary aria-[current=step]:ring-1 aria-[current=step]:ring-primary data-[slide-state=left]:opacity-70",
        "shot-tile": "justify-start overflow-hidden rounded-md border-0 active:translate-y-0",
        "film-tool":
          "text-foreground hover:bg-muted active:translate-y-0 motion-safe:active:scale-[0.97] aria-expanded:bg-primary-strong aria-expanded:text-primary-foreground",
        play: "rounded-full border-0 bg-foreground text-background active:translate-y-0 motion-safe:active:scale-[0.96]",
        "slide-card": "rounded-xs border-0 active:translate-y-0",
        chip: "rounded-full border-line bg-white font-medium text-quiet hover:bg-canvas hover:text-foreground active:translate-y-0 motion-safe:active:scale-[0.96] aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background",
        "film-option":
          "rounded-lg border-0 opacity-80 hover:opacity-100 active:translate-y-0 motion-safe:active:scale-[0.97] aria-selected:opacity-100 aria-selected:ring-2 aria-selected:ring-ring",
        "template-pill":
          "pointer-events-auto gap-2 rounded-full bg-white bg-clip-border text-[length:var(--type-dense)] font-normal text-foreground shadow-[var(--shadow-pill)] hover:shadow-[var(--shadow-pill-hover)] active:translate-y-0 active:scale-[0.97] motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none",
        "notice-dismiss":
          "rounded-full border-0 bg-white/90 text-muted-foreground shadow-[var(--shadow-notice-chip)] backdrop-blur-xs hover:bg-white hover:text-foreground active:translate-y-0 active:scale-[0.94] motion-reduce:transition-none",
        choice:
          "rounded-[var(--shape-control)] bg-clip-border font-normal tabular-nums text-quiet transition-[background-color,color,box-shadow,opacity] duration-150 ease-out hover:text-foreground active:not-aria-[haspopup]:translate-y-0 aria-checked:bg-white aria-checked:font-medium aria-checked:text-foreground aria-checked:shadow-[var(--shadow-choice)]",
        tab: "relative rounded-none border-0 font-normal text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground active:not-aria-[haspopup]:translate-y-0 aria-selected:font-medium aria-selected:text-foreground",
        quiet: "border-0 text-quiet hover:bg-canvas hover:text-foreground",
        muted: "border-0 text-muted-foreground hover:bg-canvas hover:text-foreground",
        "tag-remove":
          "rounded-full border-0 font-normal text-faint transition-colors duration-150 hover:bg-line hover:text-foreground active:translate-y-0",
        "photo-tool": photoTool,
        "photo-hold": cn(photoTool, "touch-none"),
        "photo-done":
          "bg-primary-strong text-primary-foreground hover:bg-strong-hover active:translate-y-0 motion-safe:active:scale-[0.97] aria-disabled:bg-line aria-disabled:text-quiet aria-disabled:hover:bg-line",
        "photo-choice":
          "overflow-hidden rounded-md border-0 active:not-aria-[haspopup]:translate-y-0 aria-pressed:shadow-[0_0_0_2px_var(--background),0_0_0_4px_var(--ring)]",
        "editable-label":
          "block truncate rounded-md border-0 text-left text-[length:inherit] text-foreground hover:bg-black/4 active:not-aria-[haspopup]:translate-y-0",
      },
      size: {
        default: "h-8 gap-1.5 px-2.5",
        action: "h-8 gap-1.5 px-3.5",
        "dense-action": "h-8 gap-1.5 px-3.5 text-[length:var(--type-dense)] leading-ui-tight",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[length:var(--type-dense)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3.5",
        "panel-caption":
          "h-6 gap-1 rounded-[min(var(--radius-md),12px)] px-1.5 text-[length:var(--type-caption)] font-normal text-quiet active:translate-y-0 in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3.5",
        filter: "h-6 gap-1 px-2.5 text-[length:var(--type-dense)] max-lg:px-2",
        "filter-touch": "h-10 gap-1.5 px-2.5 max-[374px]:px-2",
        "new-file": "h-7 gap-1.5 px-3 text-[length:var(--type-dense)] max-lg:gap-1 max-lg:px-2",
        compact: "h-7 gap-1 px-2.5 text-[length:var(--type-dense)]",
        moment: "-ml-1 h-5 px-1 text-[length:var(--type-badge)] leading-none font-normal active:translate-y-0",
        segment: "h-7 rounded-[calc(var(--shape-control)-2px)] px-0 text-[length:var(--type-dense)] leading-ui-tight",
        dense: "h-8 gap-1.5 px-3 text-[length:var(--type-dense)]",
        "wrap-dense":
          "h-auto min-h-8 px-2.5 py-1.5 text-left text-[length:var(--type-dense)] leading-snug break-words whitespace-normal active:translate-y-0",
        "dense-dialog": "h-9 gap-1.5 px-3 text-[length:var(--type-dense)] leading-ui-tight",
        lg: "h-9 gap-1.5 px-2.5",
        dialog: "h-9 px-4",
        pill: "h-12 rounded-full px-5 text-base",
        consent:
          "h-10 gap-1.5 rounded-[var(--shape-card)] px-0 [text-box:trim-both_cap_alphabetic] motion-safe:enabled:active:scale-[0.97]",
        icon: "size-8",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9",
        "icon-pill": "size-9 rounded-full",
        thumb: "h-auto p-1",
        film: "h-auto w-full p-0.5",
        chip: "h-7 px-3 text-[length:var(--type-caption)]",
        "dense-copy":
          "h-8 gap-1.5 ps-2.5 pe-3 text-[length:var(--type-dense)] active:translate-y-0 motion-safe:enabled:active:scale-[0.96]",
        choice: "h-8 gap-1.5 px-2 text-[length:var(--type-dense)]",
        "choice-wide": "h-8 gap-1.5 px-2.5 text-[length:var(--type-dense)]",
        tab: "h-full px-0 text-[length:var(--type-body)] leading-none",
        back: "h-8 gap-1.5 ps-1.5 pe-2.5 text-[length:var(--type-dense)] active:not-aria-[haspopup]:translate-y-0 motion-safe:transition-[transform,background-color,color,box-shadow,filter] motion-safe:duration-150 motion-safe:ease-out enabled:active:scale-[0.96]",
        entry:
          "h-9 gap-2 ps-2.5 pe-3 text-[length:var(--type-dense)] active:not-aria-[haspopup]:translate-y-0 motion-safe:transition-[transform,background-color,color,box-shadow,filter] motion-safe:duration-150 motion-safe:ease-out enabled:active:scale-[0.96]",
        tag: "h-5 gap-1 rounded-full px-2 text-[length:var(--type-caption)] font-normal active:not-aria-[haspopup]:translate-y-0 motion-safe:transition-[transform,background-color,color,box-shadow,filter] motion-safe:duration-150 motion-safe:ease-out enabled:active:scale-[0.96]",
        "tag-remove": "size-3.5 p-0 text-[length:var(--type-caption)]",
        "dense-press":
          "h-8 gap-1.5 px-3 text-[length:var(--type-dense)] active:not-aria-[haspopup]:translate-y-0 motion-safe:transition-[transform,background-color,color,box-shadow,filter] motion-safe:duration-150 motion-safe:ease-out enabled:active:scale-[0.96]",
        "dialog-press":
          "h-9 gap-1.5 px-3 text-[length:var(--type-dense)] leading-ui-tight active:not-aria-[haspopup]:translate-y-0 motion-safe:transition-[transform,background-color,color,box-shadow,filter] motion-safe:duration-150 motion-safe:ease-out enabled:active:scale-[0.96]",
        "dialog-link":
          "h-9 gap-1.5 ps-3 pe-3.5 text-[length:var(--type-dense)] leading-ui-tight active:not-aria-[haspopup]:translate-y-0 motion-safe:transition-[transform,background-color,color,box-shadow,filter] motion-safe:duration-150 motion-safe:ease-out enabled:active:scale-[0.96]",
        "sm-press":
          "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[length:var(--type-dense)] active:not-aria-[haspopup]:translate-y-0 motion-safe:transition-[transform,background-color,color,box-shadow,filter] motion-safe:duration-150 motion-safe:ease-out enabled:active:scale-[0.96]",
        "photo-tool": "h-8 gap-1.5 ps-2 pe-2.5 text-[length:var(--type-dense)]",
        "photo-touch": "h-11 gap-1.5 px-3 text-[length:var(--type-dense)]",
        "photo-square": "size-8 p-0",
        "photo-square-touch": "size-11 p-0",
        "photo-tall": "h-13 flex-col gap-1 p-0 text-[length:var(--type-badge)] leading-ui-tight",
        "photo-done-touch": "h-11 px-4 text-[length:var(--type-dense)]",
        "photo-choice": "h-10 w-13 p-0",
        "photo-chip": "h-6 rounded-full px-2.5 text-xs",
        "photo-chip-touch": "h-9 rounded-full px-3 text-xs",
        bare: "h-auto p-0",
        "template-pill": "h-8 ps-2.5 pe-3",
        "notice-cta":
          "h-8 gap-1 rounded-[var(--shape-card)] ps-3 pe-2.5 text-[length:var(--type-dense)] active:translate-y-0 enabled:active:scale-[0.97] motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    compoundVariants: [
      {
        variant: "outline",
        size: "consent",
        class:
          "border-transparent bg-white text-foreground shadow-[inset_0_0_0_1px_var(--field-edge),0_1px_2px_0_var(--black-4)]",
      },
      {
        variant: "stage",
        size: "dense",
        class: "shadow-[inset_0_0_0_1px_var(--stage-hover)]",
      },
      { variant: "editable-label", class: "px-1.5" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return <ButtonPrimitive data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }
