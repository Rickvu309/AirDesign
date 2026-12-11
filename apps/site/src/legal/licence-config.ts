import licence from "../../../../tooling/licence/licence.json"

export const holder = licence.holder
export const holderContact = licence.contact
export const legalValues = licence.legal

export const repository = "https://github.com/Rickvu309/AirDesign"

export const sourceFile = (file: string): string => `${repository}/blob/main/${file}`
export const sourceFolder = (folder: string): string => `${repository}/tree/main/${folder}`
