import React from 'react'
import { Trophy } from 'lucide-react'

const MEDAL_STYLES = {
  1: { badge: 'bg-[#e10600] text-white', border: 'border-[#e10600]/60', label: 'P1 · PREDICTED WINNER' },
  2: { badge: 'bg-zinc-200 text-zinc-900', border: 'border-zinc-500/50', label: 'P2 · PODIUM' },
  3: { badge: 'bg-amber-500 text-zinc-950', border: 'border-amber-500/50', label: 'P3 · PODIUM' },
}

export default function PodiumCard({ driver, rank }) {
  if (!driver) return null
  const style = MEDAL_STYLES[rank] || MEDAL_STYLES[3]
  const initials = driver.driver_name
    ? driver.driver_name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : driver.driver_code.slice(0, 2)

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border bg-[#111116] p-5 shadow-xl transition hover:-translate-y-0.5 ${style.border}`}
    >
      {/* Top team color bar */}
      <div
        className="absolute inset-x-0 top-0 h-1.5"
        style={{ backgroundColor: driver.team_color || '#e10600' }}
      />

      <div className="flex items-start justify-between gap-3 pt-1">
        <span className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold tracking-wider ${style.badge}`}>
          {rank === 1 && <Trophy className="h-3 w-3" />}
          {style.label}
        </span>
        <span className="font-mono text-xs text-zinc-400">Grid P{driver.grid_pos}</span>
      </div>

      <div className="mt-4 flex items-center gap-3.5">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 text-base font-black text-white shadow-inner"
          style={{ backgroundColor: `${driver.team_color || '#e10600'}33`, borderColor: `${driver.team_color || '#e10600'}80` }}
        >
          {initials}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-lg font-extrabold text-white">{driver.driver_name}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="font-mono font-bold text-zinc-200">{driver.driver_code}</span>
            <span>·</span>
            <span className="truncate">{driver.team}</span>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-zinc-800/80 pt-3">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">Podium %</div>
          <div className="mt-0.5 font-mono text-sm font-bold text-emerald-400">{driver.podium_prob}%</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">Win %</div>
          <div className="mt-0.5 font-mono text-sm font-bold text-zinc-100">{driver.win_prob}%</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">Confidence</div>
          <div className="mt-0.5 font-mono text-sm font-bold text-[#ff4d47]">{driver.confidence}%</div>
        </div>
      </div>
    </div>
  )
}
