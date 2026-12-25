import { clearFirstRequest } from "@/lib/first-request"
import { type NewFile, newFilePath } from "@/lib/new-file"

export function startNewFile(navigate: (path: string) => void) {
  return (file: NewFile) => {
    clearFirstRequest()
    navigate(newFilePath(file))
  }
}
