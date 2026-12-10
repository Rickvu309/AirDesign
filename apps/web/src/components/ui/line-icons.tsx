import type { ReactNode } from "react"

function LineIcon({ className, children }: { readonly className?: string | undefined; readonly children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  )
}

export function LinkIcon({ className }: { readonly className?: string | undefined }) {
  return (
    <LineIcon className={className}>
      <path d="M9 17H7A5 5 0 0 1 7 7h2" />
      <path d="M15 7h2a5 5 0 1 1 0 10h-2" />
      <line x1="8" x2="16" y1="12" y2="12" />
    </LineIcon>
  )
}

export function LockIcon({ className }: { readonly className?: string | undefined }) {
  return (
    <LineIcon className={className}>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </LineIcon>
  )
}

export function GlobeIcon({ className }: { readonly className?: string | undefined }) {
  return (
    <LineIcon className={className}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
      <path d="M2 12h20" />
    </LineIcon>
  )
}

export function BackArrowIcon({ className }: { readonly className?: string | undefined }) {
  return (
    <LineIcon className={className}>
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </LineIcon>
  )
}
