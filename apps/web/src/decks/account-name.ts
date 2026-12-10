export function accountName(email: string): string {
  const at = email.indexOf("@")
  const local = at === -1 ? email : email.slice(0, at)
  const plus = local.indexOf("+")
  const words = (plus === -1 ? local : local.slice(0, plus))
    .split(/[._-]+/)
    .map((word) => word.replace(/\d+$/, ""))
    .filter((word) => word !== "")
  if (words.length === 0) return email
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ")
}
