import React from 'react'

export default function ProbabilityBar({ drivers }) {
  if (!drivers || drivers.length === 0) return null

  return (
    <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#e10600]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
            Top 5 Driver Outcome Probabilities
          </h3>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-zinc-400">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-xs bg-[#e10600]" /> P1 Win</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-xs bg-emerald-500" /> Podium</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-xs bg-sky-500" /> Top 5</span>
        </div>
      </div>

      <div className="space-y-4">
        {drivers.map((d) => (
          <div key={d.driver_code} className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="h-4 w-1 rounded-full"
                  style={{ backgroundColor: d.team_color || '#e10600' }}
                />
                <span className="font-mono text-sm font-bold text-white">{d.driver_code}</span>
                <span className="text-xs text-zinc-400">{d.driver_name}</span>
              </div>
              <span className="font-mono text-xs text-zinc-400">Pred P{d.predicted_pos}</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { label: 'Win (P1)', val: d.win_prob, color: 'bg-[#e10600]' },
                { label: 'Podium (Top 3)', val: d.podium_prob, color: 'bg-emerald-500' },
                { label: 'Top 5', val: d.top5_prob, color: 'bg-sky-500' },
              ].map((m) => (
                <div key={m.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400">{m.label}</span>
                    <span className="font-mono font-semibold text-zinc-200">{m.val}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${m.color}`}
                      style={{ width: `${m.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
