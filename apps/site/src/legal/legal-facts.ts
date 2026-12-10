import { legalValues } from "./licence-config"

export type LegalValues = typeof legalValues

type Sentence = { readonly filled: (value: string) => string; readonly pending: string }

const sentences: Record<keyof LegalValues, Sentence> = {
  legalName: { filled: (value) => `Our legal name is ${value}.`, pending: "Our legal name is being settled." },
  address: { filled: (value) => `Our address is ${value}.`, pending: "Our postal address is being settled." },
  legalEmail: {
    filled: (value) => `Questions about these terms go to ${value}.`,
    pending: "The address for questions about these terms is being settled.",
  },
  privacyEmail: {
    filled: (value) => `Our privacy address is ${value}.`,
    pending: "Our privacy address is being settled.",
  },
  governingLaw: {
    filled: (value) => `These terms are governed by the law of ${value}.`,
    pending: "Which law governs these terms is being settled.",
  },
  courts: {
    filled: (value) => `A dispute goes to the courts of ${value}.`,
    pending: "Which courts hear a dispute is being settled.",
  },
  liabilityCap: {
    filled: (value) =>
      `As far as the law allows, our total liability to you for every claim about AirDesign is limited to ${value}.`,
    pending: "The limit of our liability to you is being settled.",
  },
  effectiveDate: {
    filled: (value) => `Last updated: ${value}.`,
    pending: "The date this page takes effect is being settled.",
  },
  backupWindow: {
    filled: (value) => `A backup keeps deleted material for up to ${value}.`,
    pending: "How long a backup keeps deleted material is being settled.",
  },
  exportWindow: {
    filled: (value) => `You will have ${value} to do so after we tell you.`,
    pending: "How long you will have to do so is being settled.",
  },
  logWindow: {
    filled: (value) => `Host logs are kept for ${value}.`,
    pending: "How long host logs are kept is being settled.",
  },
  transferTool: {
    filled: (value) => `For those transfers we rely on ${value}.`,
    pending: "What we rely on for those transfers is being settled.",
  },
}

export function legalSentences(values: LegalValues): Record<keyof LegalValues, string> {
  return Object.fromEntries(
    Object.entries(sentences).map(([key, sentence]) => {
      const value = values[key as keyof LegalValues].trim()
      return [key, value === "" ? sentence.pending : sentence.filled(value)]
    }),
  ) as Record<keyof LegalValues, string>
}

export const legalSaid = legalSentences(legalValues)
