import { describe, expect, it } from 'vitest'
import {
  MAX_PLAYER_AVATAR_INPUT_BYTES,
  MAX_PLAYER_AVATAR_UPLOAD_BYTES,
  PlayerAvatarError,
  preparePlayerAvatar,
  validatePlayerAvatar,
} from './playerAvatar'

describe('playerAvatar validation and preparation', () => {
  it('accepts PNG, JPEG, and WebP images up to 5 MB', () => {
    expect(validatePlayerAvatar({ type: 'image/png', size: 120_000 })).toBeNull()
    expect(validatePlayerAvatar({ type: 'image/jpeg', size: 1_500_000 })).toBeNull()
    expect(validatePlayerAvatar({ type: 'image/webp', size: MAX_PLAYER_AVATAR_INPUT_BYTES })).toBeNull()
  })

  it('rejects SVG, non-image files, empty files, and files above 5 MB', () => {
    expect(validatePlayerAvatar({ type: 'image/svg+xml', size: 1_024 })).toBe('type')
    expect(validatePlayerAvatar({ type: 'image/gif', size: 1_024 })).toBe('type')
    expect(validatePlayerAvatar({ type: 'application/pdf', size: 1_024 })).toBe('type')
    expect(validatePlayerAvatar({ type: 'image/png', size: 0 })).toBe('size')
    expect(validatePlayerAvatar({ type: 'image/jpeg', size: MAX_PLAYER_AVATAR_INPUT_BYTES + 1 })).toBe('size')
  })

  it('passes small valid images through when canvas is unavailable and rejects oversized raw fallbacks', async () => {
    const small = new File([new Uint8Array(1024)], 'avatar.png', { type: 'image/png' })
    const prepared = await preparePlayerAvatar(small)
    expect(prepared.size).toBe(1024)

    const tooLargeWithoutCanvas = new File(
      [new Uint8Array(MAX_PLAYER_AVATAR_UPLOAD_BYTES + 1)],
      'large.jpg',
      { type: 'image/jpeg' },
    )
    await expect(preparePlayerAvatar(tooLargeWithoutCanvas)).rejects.toThrow(PlayerAvatarError)

    const svg = new File(['<svg></svg>'], 'xss.svg', { type: 'image/svg+xml' })
    await expect(preparePlayerAvatar(svg)).rejects.toMatchObject({ code: 'type' })
  })
})
