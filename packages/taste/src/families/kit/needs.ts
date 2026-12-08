export const needs = {
  prove: "Give the evidence for a claim: charts, numbers and tables.",
  explain: "Show how something works, or why it happens: flows, trees and systems.",
  compare: "Set the choices side by side and say how they rank.",
  plan: "Say what happens next, when, and who does it.",
  show: "Show the real thing: pictures, screens and quotes.",
  state: "Make the point in words.",
} as const

export type Need = keyof typeof needs
