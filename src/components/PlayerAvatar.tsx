import { useState } from 'react'

export type PlayerAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl'

const SIZE_CLASSES: Record<PlayerAvatarSize, string> = {
  xs: 'size-6 text-[10px]',
  sm: 'size-7 text-xs',
  md: 'size-9 text-sm',
  lg: 'size-12 text-base',
  xl: 'size-16 text-xl',
  '2xl': 'size-20 text-2xl',
}

const TONE_CLASSES = {
  light: 'bg-green-100 text-green-900 ring-1 ring-green-200/90',
  dark: 'bg-slate-800/90 text-slate-100 ring-1 ring-white/25 shadow-[0_2px_8px_rgba(0,0,0,0.45)]',
} as const

function initialLetter(name: string): string {
  const first = name.match(/[\p{L}\p{N}]/u)?.[0]
  return first ? first.toUpperCase() : '?'
}

export function PlayerAvatar({
  name,
  avatarUrl,
  size = 'md',
  tone = 'dark',
  className = '',
}: {
  name: string
  avatarUrl?: string | null
  size?: PlayerAvatarSize
  tone?: 'light' | 'dark'
  className?: string
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const showImage = Boolean(avatarUrl && failedUrl !== avatarUrl)

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold select-none ${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]} ${className}`}
    >
      {showImage ? (
        <img
          src={avatarUrl!}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(avatarUrl!)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initialLetter(name)}</span>
      )}
    </span>
  )
}
