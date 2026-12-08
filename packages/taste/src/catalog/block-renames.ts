import shipped from "../../files/blocks/names.json" with { type: "json" }

const shippedNames: Readonly<Record<string, string | null>> = shipped

export const nameNow = (name: string) => (Object.hasOwn(shippedNames, name) ? shippedNames[name]! : name)

export const isRetired = (name: string) => nameNow(name) === null
