import React, { useEffect, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Award, TrendingUp, Loader2, Sparkles } from 'lucide-react'

const DEFAULT_DRIVERS = [
  'VER', 'PER', 'HAM', 'RUS', 'LEC', 'SAI', 'NOR', 'PIA', 'ALO', 'STR',
  'GAS', 'OCO', 'ALB', 'SAR', 'TSU', 'RIC', 'BOT', 'ZHO', 'MAG', 'HUL',
]

export default function DriverInsight({
  eventsByYear,
  selectedYear,
  selectedEvent,
  onYearChange,
  onEventChange,
}) {
  const [driver, setDriver] = useState('VER')
  const [driverList, setDriverList] = useState(DEFAULT_DRIVERS)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const eventsForYear = eventsByYear[selectedYear] || []

  const fetchInsight = async (drv = driver, yr = selectedYear, ev = selectedEvent) => {
    if (!ev || !drv) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ driver: drv, year: String(yr), event: ev })
      const res = await fetch(`/api/driver-insight?${params.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Failed to load driver insight')
      }
      setData(await res.json())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Also refresh driver dropdown options for selected race
  useEffect(() => {
    if (!selectedYear || !selectedEvent) return
    fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ year: selectedYear, event: selectedEvent }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((pred) => {
        if (pred?.all_drivers?.length) {
          const codes = pred.all_drivers.map((d) => d.driver_code)
          setDriverList(codes)
          if (!codes.includes(driver)) {
            setDriver(codes[0])
          }
        }
      })
      .catch(() => {})
  }, [selectedYear, selectedEvent])

  useEffect(() => {
    if (selectedYear && selectedEvent && driver) {
      fetchInsight(driver, selectedYear, selectedEvent)
    }
  }, [driver, selectedYear, selectedEvent])

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-4 shadow-xl">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Driver
            </label>
            <select
              value={driver}
              onChange={(e) => setDriver(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm font-semibold text-white outline-none focus:border-[#e10600]"
            >
              {driverList.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>

          <div>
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

          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Grand Prix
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
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center rounded-2xl border border-zinc-800 bg-[#111116] py-14 text-sm text-zinc-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#e10600]" />
          Analyzing driver form and circuit history...
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {data && !loading && (
        <>
          {/* Headline Callout */}
          <div className="rounded-2xl border border-[#e10600]/40 bg-gradient-to-r from-[#e10600]/15 via-[#111116] to-[#111116] p-5 shadow-xl">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#ff4d47]">
              <Sparkles className="h-4 w-4" />
              Driver Race Outlook
            </div>
            <p className="mt-1.5 text-lg font-extrabold text-white">{data.headline}</p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
                <div className="text-[10px] uppercase text-zinc-500">Predicted Finish</div>
                <div className="mt-1 font-mono text-lg font-bold text-white">P{data.driver.predicted_pos}</div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
                <div className="text-[10px] uppercase text-zinc-500">Podium Chance</div>
                <div className="mt-1 font-mono text-lg font-bold text-emerald-400">{data.driver.podium_prob}%</div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
                <div className="text-[10px] uppercase text-zinc-500">Starting Grid</div>
                <div className="mt-1 font-mono text-lg font-bold text-zinc-200">P{data.driver.grid_pos}</div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
                <div className="text-[10px] uppercase text-zinc-500">Track Avg Finish</div>
                <div className="mt-1 font-mono text-lg font-bold text-sky-400">P{data.track_stats.avg_finish}</div>
              </div>
            </div>
          </div>

          {/* Strengths */}
          <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
            <div className="mb-3 flex items-center gap-2">
              <Award className="h-4 w-4 text-[#e10600]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                Key Strengths for {data.year} {data.event}
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.strengths.map((s, idx) => (
                <span
                  key={idx}
                  className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Last 5 Form Chart */}
            <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#e10600]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                    Recent Form (Last 5 Races)
                  </h3>
                </div>
                <span className="text-xs text-zinc-500">Higher = Better Finish</span>
              </div>

              {data.last5_form.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-500">No prior races recorded yet.</div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.last5_form} margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                      <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                      <XAxis dataKey="race" tick={{ fill: '#a1a1aa', fontSize: 10 }} />
                      <YAxis
                        reversed
                        domain={[1, 20]}
                        tick={{ fill: '#a1a1aa', fontSize: 11 }}
                      />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#09090b', borderColor: '#3f3f46', borderRadius: '10px', fontSize: '12px' }}
                      />
                      <Line
                        type="monotone"
                        dataKey="finish_pos"
                        name="Finish Pos"
                        stroke={data.driver.team_color || '#e10600'}
                        strokeWidth={3}
                        dot={{ r: 5, fill: '#fff' }}
                      />
                      <Line
                        type="monotone"
                        dataKey="qualifying_pos"
                        name="Quali Pos"
                        stroke="#71717a"
                        strokeDasharray="4 4"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Track History */}
            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#111116] shadow-xl">
              <div className="border-b border-zinc-800 bg-zinc-900/60 px-5 py-3 text-xs font-bold uppercase tracking-wider text-zinc-200">
                Past Results at This Circuit ({data.track_stats.podiums}/{data.track_stats.starts} Podiums)
              </div>
              {data.track_history.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  No prior appearances at this circuit in the 2018–2024 dataset.
                </div>
              ) : (
                <div className="divide-y divide-zinc-800/60">
                  {data.track_history.map((h) => (
                    <div key={`${h.year}-${h.event}`} className="flex items-center justify-between px-5 py-3 text-sm">
                      <div>
                        <div className="font-semibold text-white">{h.year} {h.event}</div>
                        <div className="text-xs text-zinc-500">Started P{h.grid_pos}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs text-zinc-400">{h.points} pts</span>
                        <span
                          className={`inline-flex h-7 min-w-9 items-center justify-center rounded-md px-2 font-mono text-xs font-bold ${
                            h.finish_pos === 1
                              ? 'bg-[#e10600] text-white'
                              : h.finish_pos <= 3
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          P{h.finish_pos}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
