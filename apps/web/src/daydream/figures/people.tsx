import { tone } from "@/daydream/looks"

const hairCuts = [
  <path d="M-19-51a19 20 0 0 1 38 0q-6-9-17-9T-19-45z" />,
  <path d="M-21-20q-6-49 21-49t21 49q-6 5-9-2V-46q-12-3-18-11Q-9-46-12-44v22q-4 6-9 2z" />,
  <>
    <circle cy="-72" r="9" />
    <path d="M-19-46q0-22 19-22t19 22q-9-10-19-10t-19 10z" />
  </>,
  <path d="M-20-44q-3-24 17-25 22-2 22 18-10 1-19-5-4 10-20 12z" />,
  <>
    <path d="M-18-42q6 24 18 24t18-24v9q-2 21-18 21t-18-21z" />
    <path d="M-19-46q0-21 19-21t19 21q-9-8-19-8t-19 8z" />
  </>,
]

type SitterProps = { x: number; y: number; scale: number; index: number }

const at = ({ x, y, scale }: Omit<SitterProps, "index">): string =>
  `translate(${String(x)} ${String(y)}) scale(${String(scale)})`

export function Person({ index, ...place }: SitterProps) {
  const skin = `var(--dream-skin-${String(index % 6)})`
  const coat = [tone.accent, tone.second, tone.quiet][index % 3]
  return (
    <g transform={at(place)}>
      <path d="M-38 34V20Q-38-4-13-8h26Q38-4 38 20v14z" fill={coat} />
      <path d="M-8-24h16v17q-8 9-16 0z" fill={skin} />
      <path d="M-8-15q8 8 16 0v-6H-8z" fill="var(--dream-soft-shade)" />
      <ellipse cy="-41" rx="17" ry="20" fill={skin} />
      <g fill={`var(--dream-hair-${String((index * 5 + 1) % 6)})`}>{hairCuts[index % 5]}</g>
    </g>
  )
}

export function Cat({ index, ...place }: SitterProps) {
  const coat = index % 5
  const fur = `var(--dream-fur-${String(coat)})`
  const stripe = coat === 2 ? "var(--dream-cream-stripe)" : "var(--dream-shade)"
  const eye = coat === 1 || coat === 4 ? "var(--dream-night-eye)" : "var(--dream-cat-eye)"
  return (
    <g transform={at(place)}>
      <path d="M-34 34Q-36-4 0-6 36-4 34 34z" fill={fur} />
      <path d="M-24-28-21-62-4-48h8l17-14 3 34Q22-10 0-10T-24-28z" fill={fur} />
      <path d="M-19-53l1 13 8-6zM19-53l-1 13-8-6z" fill="var(--dream-ear)" />
      <path d="M-5-47v7M0-48v9M5-47v7" stroke={stripe} strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="-10" cy="-31" rx="3" ry="4.4" fill={eye} />
      <ellipse cx="10" cy="-31" rx="3" ry="4.4" fill={eye} />
      <path d="M-3-23h6l-3 3.5z" fill="var(--dream-nose)" />
      <path d="M-13-21l-16-3M-13-18l-15 3M13-21l16-3M13-18l15 3" stroke={stripe} strokeWidth="1.6" />
      <path d="M-9-6 0 2l9-8 3 5-12 26L-12-1z" fill={tone.accent} />
    </g>
  )
}

export function NappingCat(place: Omit<SitterProps, "index">) {
  return (
    <g transform={at(place)} fill="var(--dream-fur-0)" strokeLinecap="round">
      <path d="M-40 0q-4-30 26-32 40-2 46 32z" />
      <path d="M32 0q18-2 14-14" stroke="var(--dream-fur-0)" strokeWidth="7" fill="none" />
      <path d="M-50-6l0-20 11 7h8l10-8 1 20q-3 8-16 8t-14-7z" />
      <path d="M-44-8q3 3 6 0M-31-8q3 3 6 0" stroke="var(--dream-closed-eye)" strokeWidth="2" fill="none" />
      <path d="M0-31v9M9-30v8M18-27v7" stroke="var(--dream-shade)" strokeWidth="3.5" />
    </g>
  )
}
