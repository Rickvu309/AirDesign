import { guide } from "@airdesign/taste"

export const mainExample = (name: string) =>
  [...guide(name)!.markdown.matchAll(/```[a-z]*\n([\s\S]*?)\n```/g)]
    .map(([, code]) => code!)
    .toSorted((a, b) => b.length - a.length)[0]!
