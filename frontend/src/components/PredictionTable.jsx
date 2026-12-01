import React from 'react'

export default function PredictionTable({ rows }) {
  if (!rows || rows.length === 0) return null

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#111116] shadow-xl">
      <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/60 px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#e10600]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
            Predicted Top 10 Classification
          </h3>
        </div>
        <span className="text-xs text-zinc-500">ML Regression + Classifier</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-800/80 bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <th className="px-4 py-3">Pred Pos</th>
              <th className="px-4 py-3">Driver</th>
              <th className="px-4 py-3">Team</th>
              <th className="px-4 py-3">Grid</th>
              <th className="px-4 py-3">Pred Finish</th>
              <th className="px-4 py-3">Podium %</th>
              <th className="px-4 py-3">Points</th>
              <th className="px-4 py-3">Confidence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {rows.map((r) => (
              <tr key={r.driver_code} className="transition-colors hover:bg-zinc-900/60">
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold ${
                      r.predicted_pos === 1
                        ? 'bg-[#e10600] text-white'
                        : r.predicted_pos <= 3
                        ? 'bg-zinc-200/15 text-white border border-zinc-500/40'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {r.predicted_pos}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-4 w-1 rounded-full"
                      style={{ backgroundColor: r.team_color || '#e10600' }}
                    />
                    <span className="font-mono font-bold text-white">{r.driver_code}</span>
                    <span className="hidden sm:inline text-xs text-zinc-400">{r.driver_name}</span>
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-300">{r.team}</td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-zinc-300">
                  P{r.grid_pos}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-zinc-200">
                  {r.predicted_score.toFixed(2)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-emerald-400">
                  {r.podium_prob}%
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-zinc-100">
                  {r.points_predicted} pts
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-20 overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#e10600] to-[#ff4d47]"
                        style={{ width: `${r.confidence}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs text-zinc-300">{r.confidence}%</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
