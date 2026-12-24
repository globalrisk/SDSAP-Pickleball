export function ProfileStatCard({ label, value, accent = 'neutral' }: {
  label: string; value: string; accent?: 'up' | 'down' | 'neutral'
}) {
  const color = accent === 'up' ? 'text-[#34D399]' : accent === 'down' ? 'text-[#F87171]' : 'text-[#F8FAFC]'
  return (
    <div className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 shadow-[0_10px_28px_-12px_rgba(2,6,23,0.72)]">
      <p className="text-xs font-semibold uppercase tracking-wider text-[#B6C2D4]">{label}</p>
      <p className={`mt-1.5 break-words text-2xl font-extrabold tabular-nums sm:text-[28px] ${color}`}>{value}</p>
    </div>
  )
}
