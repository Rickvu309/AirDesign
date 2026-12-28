import { useEffect, useRef, useState } from "react"
import { airaFilenameCap } from "@airdesign/catalog"
import type { Attachment } from "@/aira/aira-attachments"
import type { AiraPhotos } from "@/aira/aira-remote"
import { isSong, songAccept } from "@/lib/song-file"
import type { useAiraFiles } from "@/aira/use-aira-files"

export const recordingAccept = `.mp4,.mov,${songAccept}`
export const isRecording = ({ type, name }: Pick<File, "type" | "name">): boolean =>
  type.startsWith("video/") || /\.(mp4|mov|m4v)$/iu.test(name)

const attachmentOf = (file: File, told: string): Attachment => {
  const name = file.name.trim().slice(0, airaFilenameCap) || "Recording"
  return {
    details: { name, bytes: file.size, kind: "document" },
    source: { type: "document", title: name, source: { type: "text", media_type: "text/plain", data: told } },
  }
}

export function useBroughtFiles(
  photos: AiraPhotos | undefined,
  attached: ReturnType<typeof useAiraFiles>,
  ready: boolean,
  lost: () => void,
) {
  const [sending, setSending] = useState(0)
  const latest = useRef(attached)
  useEffect(() => {
    latest.current = attached
  })

  async function record(file: File, keep: AiraPhotos["record"]) {
    setSending((now) => now + 1)
    try {
      const told = await keep(file)
      if (told === undefined) lost()
      else void latest.current.attach([attachmentOf(file, told)], true, true)
    } finally {
      setSending((now) => now - 1)
    }
  }

  return {
    coming: photos?.coming === true || sending > 0,
    attach: async (picked: readonly File[]) => {
      if (photos === undefined) return attached.attach(picked, ready)
      const recordings = picked.filter((file) => isRecording(file) || isSong(file))
      const others = picked.filter((file) => !isRecording(file) && !isSong(file))
      const pictures = others.filter(({ type }) => type.startsWith("image/"))
      photos.take(pictures, lost)
      if (ready) for (const file of recordings) void record(file, photos.record)
      return attached.attach(others, ready, pictures.length === others.length)
    },
  }
}
