const LEAGUE_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
const MAX_LEAGUE_LOGO_BYTES = 2 * 1024 * 1024

export const leagueLogoAccept = LEAGUE_LOGO_TYPES.join(',')

export function validateLeagueLogo(file: Pick<File, 'size' | 'type'>): 'type' | 'size' | null {
  if (!LEAGUE_LOGO_TYPES.includes(file.type)) return 'type'
  if (file.size > MAX_LEAGUE_LOGO_BYTES) return 'size'
  return null
}
