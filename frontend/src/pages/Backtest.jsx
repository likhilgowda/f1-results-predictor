import React, { useEffect, useState } from 'react'
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
} from 'recharts'
import { CheckCircle2, XCircle, Loader2, BarChart2 } from 'lucide-react'

export default function Backtest({
  eventsByYear,
  selectedYear,
  selectedEvent,
  onYearChange,
  onEventChange,
}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const eventsForYear = eventsByYear[selectedYear] || []

  const runBacktest = async (yr = selectedYear, ev = selectedEvent) => {
    if (!ev) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ year: String(yr), event: ev })
      const res = await fetch(`/api/backtest?${params.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Backtest failed')
      }
      setData(await res.json())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (selectedYear && selectedEvent) {
      runBacktest(selectedYear, selectedEvent)
    }
  }, [selectedYear, selectedEvent])

  const actualTop10Set = new Set((data?.actual_top10 || []).map((r) => r.driver_code))
  const predTop10Set = new Set((data?.predicted_top10 || []).map((r) => r.driver_code))

  return (
    <div className="space-y-6">
      {/* Selector */}
      <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-4 shadow-xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="w-full sm:w-36">
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Year
            </label>
            <select
              value={selectedYear}
              onChange={(e) => onYearChange(Number(e.target.value))}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm font-semibold text-white outline-none focus:border-[#e10600]"
            >
              {Object.keys(eventsByYear)
                .map(Number)
                .sort((a, b) => b - a)
                .map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex-1">
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Past Grand Prix
            </label>
            <select
              value={selectedEvent}
              onChange={(e) => onEventChange(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm font-semibold text-white outline-none focus:border-[#e10600]"
            >
              {eventsForYear.map((ev) => (
                <option key={ev.event} value={ev.event}>
                  R{ev.round} · {ev.event}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => runBacktest(selectedYear, selectedEvent)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#e10600] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#c80500] cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <BarChart2 className="h-4 w-4" />}
            Run Backtest
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {data && (
        <>
          {/* Score Banner */}
          <div className="rounded-2xl border border-[#e10600]/40 bg-gradient-to-r from-[#e10600]/15 via-[#111116] to-[#111116] p-5 shadow-xl">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#ff4d47]">
                  {data.year} {data.event} · Backtest Accuracy
                </div>
                <p className="mt-1 text-lg font-extrabold text-white">{data.score.summary}</p>
              </div>

              <div className="flex flex-wrap gap-3">
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-2">
                  <div className="text-[10px] uppercase text-zinc-500">Top 10 Hits</div>
                  <div className="font-mono text-base font-bold text-white">{data.score.top10_correct}/10</div>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-2">
                  <div className="text-[10px] uppercase text-zinc-500">Podium Hits</div>
                  <div className="font-mono text-base font-bold text-emerald-400">{data.score.podium_correct}/3</div>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-2">
                  <div className="text-[10px] uppercase text-zinc-500">Race MAE</div>
                  <div className="font-mono text-base font-bold text-sky-400">{data.score.race_mae} pos</div>
                </div>
              </div>
            </div>
          </div>

          {/* Side by Side Top 10 */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Predicted Top 10 */}
            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#111116] shadow-xl">
              <div className="border-b border-zinc-800 bg-zinc-900/60 px-5 py-3 text-xs font-bold uppercase tracking-wider text-zinc-200">
                Predicted Top 10
              </div>
              <div className="divide-y divide-zinc-800/60">
                {data.predicted_top10.map((r) => {
                  const inActual = actualTop10Set.has(r.driver_code)
                  return (
                    <div key={r.driver_code} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <div className="flex items-center gap-3">
                        <span className="w-6 font-mono text-xs font-bold text-zinc-400">P{r.predicted_pos}</span>
                        <span className="h-4 w-1 rounded-full" style={{ backgroundColor: r.team_color }} />
                        <span className="font-mono font-bold text-white">{r.driver_code}</span>
                        <span className="text-xs text-zinc-400">{r.team}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-zinc-400">Actual P{r.actual_finish}</span>
                        {inActual ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <XCircle className="h-4 w-4 text-zinc-600" />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Actual Top 10 */}
            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#111116] shadow-xl">
              <div className="border-b border-zinc-800 bg-zinc-900/60 px-5 py-3 text-xs font-bold uppercase tracking-wider text-zinc-200">
                Actual Race Top 10
              </div>
              <div className="divide-y divide-zinc-800/60">
                {data.actual_top10.map((r) => {
                  const inPred = predTop10Set.has(r.driver_code)
                  return (
                    <div key={r.driver_code} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <div className="flex items-center gap-3">
                        <span className="w-6 font-mono text-xs font-bold text-zinc-400">P{r.actual_pos}</span>
                        <span className="h-4 w-1 rounded-full" style={{ backgroundColor: r.team_color }} />
                        <span className="font-mono font-bold text-white">{r.driver_code}</span>
                        <span className="text-xs text-zinc-400">{r.team}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-zinc-400">Grid P{r.grid_pos}</span>
                        {inPred ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <XCircle className="h-4 w-4 text-zinc-600" />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Scatter Chart */}
          <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                Predicted Position vs Actual Position (Diagonal = Perfect Prediction)
              </h3>
              <span className="text-xs text-zinc-500">All {data.scatter.length} drivers</span>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 20, bottom: 20, left: 0 }}>
                  <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="predicted_pos"
                    name="Predicted"
                    domain={[1, 20]}
                    tick={{ fill: '#a1a1aa', fontSize: 12 }}
                    label={{ value: 'Predicted Position', position: 'bottom', fill: '#a1a1aa', fontSize: 12 }}
                  />
                  <YAxis
                    type="number"
                    dataKey="actual_pos"
                    name="Actual"
                    domain={[1, 20]}
                    tick={{ fill: '#a1a1aa', fontSize: 12 }}
                    label={{ value: 'Actual Position', angle: -90, position: 'insideLeft', fill: '#a1a1aa', fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    content={({ payload }) => {
                      if (!payload || !payload.length) return null
                      const d = payload[0].payload
                      return (
                        <div className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 shadow-lg">
                          <div className="font-bold text-white">{d.driver} ({d.team})</div>
                          <div>Predicted: P{d.predicted_pos}</div>
                          <div>Actual: P{d.actual_pos}</div>
                          <div>Grid: P{d.grid_pos}</div>
                        </div>
                      )
                    }}
                  />
                  <ReferenceLine
                    segment={[{ x: 1, y: 1 }, { x: 20, y: 20 }]}
                    stroke="#e10600"
                    strokeDasharray="5 5"
                    strokeWidth={2}
                  />
                  <Scatter data={data.scatter}>
                    {data.scatter.map((entry, idx) => (
                      <Cell key={idx} fill={entry.team_color || '#e10600'} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
