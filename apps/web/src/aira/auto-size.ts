const key = "airdesign.auto-size"
const remembered = 20

let noted: readonly string[] = []

function files(): readonly string[] {
  try {
    return localStorage.getItem(key)?.split(" ") ?? noted
  } catch {
    return noted
  }
}

export function leaveSizeOnAuto(deck: string): void {
  noted = [...files().filter((file) => file !== deck), deck].slice(-remembered)
  try {
    localStorage.setItem(key, noted.join(" "))
  } catch {
    return
  }
}

export const sizeOnAuto = (deck: string): boolean => files().includes(deck)
