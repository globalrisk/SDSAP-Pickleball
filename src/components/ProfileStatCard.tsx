export function ProfileStatCard({ label, value, accent = 'neutral' }: {
  label: string; value: string; accent?: 'up' | 'down' | 'neutral'
}) {
  const color = accent === 'up' ? 'text-emerald-300' : accent === 'down' ? 'text-rose-400' : 'text-white'
  return <div className="rounded-xl border border-slate-700/80 bg-[#0b111e] px-3 py-3 shadow-md sm:px-4">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
    <p className={`mt-1 break-words text-xl font-bold sm:text-2xl ${color}`}>{value}</p>
  </div>
}
