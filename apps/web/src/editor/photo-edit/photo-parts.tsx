import { type ComponentProps, type ReactNode, useLayoutEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { photoCopy } from "@/copy/photo-copy"
import { composing } from "@/lib/composing"
import { cn } from "@/lib/class-names"

const drawings = {
  cutOut: '<circle cx="6" cy="6" r="2.75"/><circle cx="6" cy="18" r="2.75"/><path d="M8.2 7.7 20 17M8.2 16.3 20 7"/>',
  erase:
    '<path d="m7.5 20-4-4a2 2 0 0 1 0-2.8l9.2-9.2a2 2 0 0 1 2.8 0l5 5a2 2 0 0 1 0 2.8L12.3 20z"/><path d="M21 20H7.5M8.3 8.4l7.8 7.8"/>',
  light:
    '<circle cx="12" cy="12" r="3.75"/><path d="M12 2.8v1.9M12 19.3v1.9M2.8 12h1.9M19.3 12h1.9M5.5 5.5l1.3 1.3M17.2 17.2l1.3 1.3M18.5 5.5l-1.3 1.3M6.8 17.2l-1.3 1.3"/>',
  look: '<circle cx="9" cy="15" r="5.75"/><circle cx="15" cy="15" r="5.75"/><circle cx="12" cy="9" r="5.75"/>',
  straighten: '<path d="M6.5 2.5v13a2 2 0 0 0 2 2h13"/><path d="M2.5 6.5h13a2 2 0 0 1 2 2v13"/>',
  compare:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 2v20"/><path d="M12 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7z" fill="currentColor" stroke="none" opacity=".35"/>',
  original: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  remove: '<path d="M6 6l12 12M18 6 6 18"/>',
} as const

type PhotoDrawing = keyof typeof drawings

export function PhotoIcon({ name, size = 16 }: { readonly name: PhotoDrawing; readonly size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: drawings[name] }}
    />
  )
}

export type BarSize = "pointer" | "finger" | "phone"

type ToolProps = {
  readonly icon?: PhotoDrawing
  readonly label: string
  readonly size: BarSize
  readonly on?: boolean
  readonly off?: boolean
  readonly bare?: boolean
  readonly tall?: boolean
} & Pick<ComponentProps<typeof Button>, "onClick" | "ref">

export function ToolButton({ icon, label, size, on, off = false, bare = false, tall = false, ...rest }: ToolProps) {
  return (
    <Button
      type="button"
      variant="photo-tool"
      size={
        tall
          ? "photo-tall"
          : bare
            ? size === "pointer"
              ? "photo-square"
              : "photo-square-touch"
            : size === "pointer"
              ? "photo-tool"
              : "photo-touch"
      }
      aria-label={label}
      {...(bare ? { title: label } : {})}
      {...(on === undefined ? {} : { "aria-pressed": on })}
      {...(off ? { "aria-disabled": true } : {})}
      className={tall ? "min-w-0 flex-1" : undefined}
      {...rest}
    >
      {icon === undefined ? null : <PhotoIcon name={icon} size={tall ? 18 : 16} />}
      {bare ? null : <span className={tall ? "max-w-full truncate" : undefined}>{label}</span>}
    </Button>
  )
}

export function DoneButton({
  size,
  label = photoCopy.done,
  off = false,
  onClick,
}: {
  readonly size: BarSize
  readonly label?: string
  readonly off?: boolean
  readonly onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant="photo-done"
      size={size === "pointer" ? "action" : "photo-done-touch"}
      disabled={off}
      focusableWhenDisabled
      onClick={onClick}
    >
      {label}
    </Button>
  )
}

export function CompareButton({
  size,
  onCompare,
  words = false,
}: {
  readonly size: BarSize
  readonly onCompare: (on: boolean) => void
  readonly words?: boolean
}) {
  const button = useRef<HTMLButtonElement>(null)
  const latest = useRef(onCompare)
  useLayoutEffect(() => {
    latest.current = onCompare
  })
  useLayoutEffect(() => {
    const element = button.current
    if (element === null) return
    const show = (event: PointerEvent) => {
      if (event.button === 0) latest.current(true)
    }
    const press = (event: KeyboardEvent) => {
      if (composing(event)) return
      if (event.key !== " " && event.key !== "Enter") return
      event.preventDefault()
      if (!event.repeat) latest.current(true)
    }
    const hide = () => latest.current(false)
    const menu = (event: Event) => event.preventDefault()
    element.addEventListener("pointerdown", show)
    element.addEventListener("keydown", press)
    element.addEventListener("contextmenu", menu)
    const endings = ["pointerup", "pointercancel", "keyup", "blur"] as const
    for (const ending of endings) window.addEventListener(ending, hide)
    element.addEventListener("blur", hide)
    return () => {
      hide()
      element.removeEventListener("pointerdown", show)
      element.removeEventListener("keydown", press)
      element.removeEventListener("contextmenu", menu)
      element.removeEventListener("blur", hide)
      for (const ending of endings) window.removeEventListener(ending, hide)
    }
  }, [])
  return (
    <Button
      ref={button}
      type="button"
      variant="photo-hold"
      size={words ? "photo-touch" : size === "pointer" ? "photo-square" : "photo-square-touch"}
      aria-label={photoCopy.compare}
      title={photoCopy.compare}
    >
      <PhotoIcon name="compare" />
      {words ? photoCopy.compareShort : null}
    </Button>
  )
}

export function BarRule() {
  return <span aria-hidden="true" className="mx-1 h-5.5 w-px shrink-0 bg-field-edge" />
}

export function Bar({
  label,
  size,
  arriving,
  wrap = false,
  children,
}: {
  readonly label: string
  readonly size: BarSize
  readonly arriving: boolean
  readonly wrap?: boolean
  readonly children: ReactNode
}) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      data-photo-bar={label}
      className={cn(
        "pointer-events-auto flex items-center gap-0.5 rounded-xl bg-white p-1 whitespace-nowrap shadow-[0px_0px_0px_1px_var(--field-edge),0px_4px_12px_var(--black-6)] select-none",
        arriving ? "photo-bar-in" : null,
        size === "phone" ? "w-full justify-between p-1.5" : "w-max",
        wrap && size === "phone" ? "flex-wrap gap-1" : null,
      )}
    >
      {children}
    </div>
  )
}
