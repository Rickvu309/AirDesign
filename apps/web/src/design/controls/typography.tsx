import { useEffect, useState } from "react"
import { fontsFor } from "@airdesign/render"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { designCopy } from "@/copy/design-copy"
import { textCopy } from "@/copy/text-copy"
import type { ControlProps } from "@/design/panel"

export function TypographyControl({ control, onChange }: ControlProps) {
  const loader = typeof document === "undefined" ? undefined : fontsFor(document)
  const chosen = control.choices?.find((choice) => choice.value === control.value)
  const chosenFont = chosen?.font
  const chosenWeight = typeof chosen?.appearance?.fontWeight === "number" ? chosen.appearance.fontWeight : 400
  const key = chosenFont === undefined ? "" : `${chosenFont}:${String(chosenWeight)}`
  const [loaded, setLoaded] = useState("")
  const ready = loader === undefined || chosenFont === undefined || loader.faceReady(chosenFont, chosenWeight)
  useEffect(() => {
    if (loader === undefined || chosenFont === undefined || ready) return
    let current = true
    void loader.loadFace(chosenFont, chosenWeight).then(() => {
      if (current) setLoaded(key)
    })
    return () => {
      current = false
    }
  }, [chosenFont, chosenWeight, key, loader, ready])
  const servedFace = chosenFont === undefined ? undefined : loader?.servedFaceFamily(chosenFont, chosenWeight)
  const triggerStyle =
    chosen?.appearance === undefined
      ? undefined
      : servedFace === undefined
        ? chosen.appearance
        : {
            ...chosen.appearance,
            fontFamily: `${JSON.stringify(servedFace)}, ${chosen.appearance.fontFamily ?? "sans-serif"}`,
          }
  return (
    <div data-fonts-pending={!ready && loaded !== key ? "" : undefined}>
      <Select
        value={chosen?.value ?? null}
        onValueChange={(value) => {
          if (value !== null) onChange(value)
        }}
      >
        <SelectTrigger
          aria-label={textCopy.style}
          disabled={!control.choices?.length}
          variant="panel"
          size={chosen === undefined ? "dense" : "default"}
          className="w-full px-2"
          style={triggerStyle}
        >
          <SelectValue>
            {() => chosen?.label ?? (control.mixed ? designCopy.mixed : (control.placeholder ?? textCopy.custom))}
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} align="start" className="max-h-96 rounded-xl">
          <SelectGroup className="p-0">
            <SelectLabel className="border-b px-3 py-2.5 text-sm font-medium text-foreground">
              {textCopy.styles}
            </SelectLabel>
            <div className="p-1">
              {control.choices?.map((choice) => (
                <SelectItem
                  key={choice.value}
                  value={choice.value}
                  variant="panel"
                  check="start"
                  className="py-1.5"
                  title={choice.label}
                >
                  <span className="min-w-0 truncate">
                    {choice.label}
                    {choice.detail === undefined ? null : (
                      <>
                        {" "}
                        <span className="text-muted-foreground">{choice.detail}</span>
                      </>
                    )}
                  </span>
                </SelectItem>
              ))}
            </div>
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}
