import { cn } from "@/lib/class-names"

const thumb =
  "[&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-[0_0_0_1px_var(--field-edge),0_1px_3px_var(--black-20)] [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_var(--field-edge),0_1px_3px_var(--black-20)]"

export function Slider({
  value,
  words,
  min,
  max,
  step,
  onChange,
  className,
}: {
  readonly value: number
  readonly words: string
  readonly min: number
  readonly max: number
  readonly step: number
  readonly onChange: (value: number) => void
  readonly className?: string
}) {
  const share = `${String(((value - min) / (max - min)) * 100)}%`
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-valuetext={words}
      onChange={(event) => onChange(Number(event.target.value))}
      className={cn(
        "h-1 min-w-0 cursor-pointer appearance-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4",
        thumb,
        className,
      )}
      style={{ backgroundImage: `linear-gradient(to right, var(--primary) ${share}, var(--line) ${share})` }}
    />
  )
}
