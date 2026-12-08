export function PicturePreview({ src }: { readonly src: string | null }) {
  return (
    <div className="flex flex-col gap-2" data-picture-preview>
      <div
        className="aspect-[var(--ratio-picture-preview)] overflow-hidden rounded-[var(--shape-control)]"
        style={{ background: "var(--fill-transparency)" }}
      >
        {src === null ? null : <img src={src} alt="" className="size-full object-contain" />}
      </div>
    </div>
  )
}
