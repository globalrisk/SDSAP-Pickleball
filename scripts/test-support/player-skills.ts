// Retained database contract fixtures for legacy peer-skill submissions.
export const PLAYER_SKILLS = [
  'drive', 'drop', 'serve', 'dink', 'return', 'volley', 'lob', 'reset', 'overhead',
  'footwork', 'hand_speed', 'stamina', 'positioning', 'shot_selection',
  'game_iq', 'mental_game', 'teamwork', 'consistency',
] as const

export type SkillScores = Record<typeof PLAYER_SKILLS[number], number | null>

export interface SkillSummary {
  skills: Record<keyof SkillScores, { average: number | null; count: number }>
  raterCount: number
  groupRaterCounts: { shots: number; attributes: number }
}
