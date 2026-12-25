import { claudeLogo, openAiLogo } from "./agent-brand-logos"

export const agents = [
  { key: "hot", name: "Claude", ask: "Winter is coming. Make it hot.", color: "#b5563a", logo: claudeLogo },
  { key: "spanish", name: "Codex", ask: "Now in Spanish.", color: "#111111", logo: openAiLogo },
  { key: "price", name: "Your agent", ask: "Put the price on it.", color: "#2d6fcd", logo: undefined },
] as const

export const posterCapHeight = 86

export const posterLines = [
  [
    { words: "STILL COLD", left: 2, width: 392, when: "cold english" },
    { words: "STILL HOT", left: 2, width: 346.8, when: "hot english" },
    { words: "SIGUE FRÍO", left: 2, width: 383.5, when: "cold spanish" },
    { words: "SIGUE CALIENTE", left: 2, width: 556.1, when: "hot spanish" },
  ],
  [
    { words: "TOMORROW.", left: 0, width: 447.6, when: "english" },
    { words: "MAÑANA.", left: 3, width: 337.8, when: "spanish" },
  ],
] as const
