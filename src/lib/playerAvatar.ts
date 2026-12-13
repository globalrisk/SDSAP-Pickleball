const PLAYER_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const MAX_PLAYER_AVATAR_INPUT_BYTES = 5 * 1024 * 1024
export const MAX_PLAYER_AVATAR_UPLOAD_BYTES = 2 * 1024 * 1024
const PLAYER_AVATAR_MAX_DIMENSION = 512

export const playerAvatarAccept = PLAYER_AVATAR_TYPES.join(',')

export type PlayerAvatarValidationError = 'type' | 'size'

export class PlayerAvatarError extends Error {
  code: PlayerAvatarValidationError | 'decode'
  constructor(code: PlayerAvatarValidationError | 'decode', message: string) {
    super(message)
    this.name = 'PlayerAvatarError'
    this.code = code
  }
}

export function validatePlayerAvatar(
  file: Pick<File, 'size' | 'type'>,
): PlayerAvatarValidationError | null {
  if (!PLAYER_AVATAR_TYPES.includes(file.type as (typeof PLAYER_AVATAR_TYPES)[number])) {
    return 'type'
  }
  if (file.size <= 0 || file.size > MAX_PLAYER_AVATAR_INPUT_BYTES) {
    return 'size'
  }
  return null
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality)
  })
}

async function decodeImage(file: File): Promise<{
  source: CanvasImageSource
  width: number
  height: number
  release: () => void
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      }
    } catch {
      // Fall through to HTMLImageElement decoding for broader browser support.
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new PlayerAvatarError('decode', 'Could not read image file.'))
      img.src = objectUrl
    })
    return {
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      release: () => URL.revokeObjectURL(objectUrl),
    }
  } catch (error) {
    URL.revokeObjectURL(objectUrl)
    throw error
  }
}

/**
 * Validates and center-crops/resizes a player profile image to a crisp square
 * WebP/JPEG within the Storage bucket size limit.
 */
export async function preparePlayerAvatar(file: File): Promise<Blob> {
  const invalid = validatePlayerAvatar(file)
  if (invalid === 'type') {
    throw new PlayerAvatarError('type', 'Profile picture must be PNG, JPG, or WebP.')
  }
  if (invalid === 'size') {
    throw new PlayerAvatarError('size', 'Profile picture must be 5 MB or smaller.')
  }

  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    if (file.size > MAX_PLAYER_AVATAR_UPLOAD_BYTES) {
      throw new PlayerAvatarError('size', 'Profile picture must be 2 MB or smaller.')
    }
    return file
  }

  const canvas = document.createElement('canvas')
  const context = canvas.getContext?.('2d')
  if (!context) {
    if (file.size > MAX_PLAYER_AVATAR_UPLOAD_BYTES) {
      throw new PlayerAvatarError('size', 'Profile picture must be 2 MB or smaller.')
    }
    return file
  }

  const decoded = await decodeImage(file)
  try {
    if (decoded.width <= 0 || decoded.height <= 0) {
      throw new PlayerAvatarError('decode', 'Could not read image dimensions.')
    }

    const cropSide = Math.min(decoded.width, decoded.height)
    const sx = Math.floor((decoded.width - cropSide) / 2)
    const sy = Math.floor((decoded.height - cropSide) / 2)
    const targetSide = Math.max(1, Math.min(PLAYER_AVATAR_MAX_DIMENSION, cropSide))

    canvas.width = targetSide
    canvas.height = targetSide
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.clearRect(0, 0, targetSide, targetSide)
    context.drawImage(decoded.source, sx, sy, cropSide, cropSide, 0, 0, targetSide, targetSide)

    // Preserve alpha when input is PNG/WebP by trying WebP first; fall back to JPEG.
    const webp = await canvasToBlob(canvas, 'image/webp', 0.86)
    const output =
      webp && webp.type === 'image/webp'
        ? webp
        : await canvasToBlob(canvas, 'image/jpeg', 0.88)

    if (!output) {
      if (file.size > MAX_PLAYER_AVATAR_UPLOAD_BYTES) {
        throw new PlayerAvatarError('size', 'Profile picture must be 2 MB or smaller.')
      }
      return file
    }

    if (output.size > MAX_PLAYER_AVATAR_UPLOAD_BYTES) {
      throw new PlayerAvatarError('size', 'Profile picture must be 2 MB or smaller.')
    }
    return output
  } finally {
    decoded.release()
  }
}
