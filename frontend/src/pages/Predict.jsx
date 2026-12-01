import React, { useEffect, useState } from 'react'
import { Play, Sliders, Thermometer, CloudRain, MapPin, Loader2 } from 'lucide-react'
import PodiumCard from '../components/PodiumCard'
import PredictionTable from '../components/PredictionTable'
import ProbabilityBar from '../components/ProbabilityBar'

export default function Predict({
  eventsByYear,
  selectedYear,
  selectedEvent,
  onYearChange,
  onEventChange,
}) {
  const [prediction, setPrediction] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // What-If state
  const [whatIfDriver, setWhatIfDriver] = useState('VER')
  const [whatIfGrid, setWhatIfGrid] = useState(5)
  const [whatIfResult, setWhatIfResult] = useState(null)
  const [whatIfLoading, setWhatIfLoading] = useState(false)

  const eventsForYear = eventsByYear[selectedYear] || []

  const runPredict = async (yr = selectedYear, ev = selectedEvent) => {
    if (!ev) return
    setLoading(true)
    setError(null)
    setWhatIfResult(null)
    try {
      const res = await fetch('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year: yr, event: ev }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `Prediction failed (${res.status})`)
      }
      const data = await res.json()
      setPrediction(data)
      if (data.all_drivers && data.all_drivers.length > 0) {
        const firstDrv = data.all_drivers[0]
        setWhatIfDriver(firstDrv.driver_code)
        setWhatIfGrid(Math.min(20, firstDrv.grid_pos === 1 ? 5 : 1))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (selectedYear && selectedEvent && !prediction) {
      runPredict(selectedYear, selectedEvent)
    }
  }, [selectedYear, selectedEvent])

  const runWhatIf = async (drv, newGrid) => {
    if (!selectedEvent || !drv) return
    setWhatIfLoading(true)
    try {
      const res = await fetch('/api/predict-whatif', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: selectedYear,
          event: selectedEvent,
          driver: drv,
          new_grid: Number(newGrid),
        }),
      })
      if (!res.ok) return
      const data = await res.json()
      setWhatIfResult(data)
    } finally {
      setWhatIfLoading(false)
    }
  }

  useEffect(() => {
    if (!prediction) return
    const timer = setTimeout(() => {
      runWhatIf(whatIfDriver, whatIfGrid)
    }, 150)
    return () => clearTimeout(timer)
  }, [whatIfDriver, whatIfGrid, prediction])

  return (
    <div className="space-y-6">
      {/* Top Controls Bar */}
      <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-4 shadow-xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="w-full sm:w-36">
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Season Year
            </label>
            <select
              value={selectedYear}
              onChange={(e) => {
                const yr = Number(e.target.value)
                onYearChange(yr)
              }}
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
              Grand Prix Event
            </label>
            <select
              value={selectedEvent}
              onChange={(e) => onEventChange(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm font-semibold text-white outline-none focus:border-[#e10600]"
            >
              {eventsForYear.map((ev) => (
                <option key={ev.event} value={ev.event}>
                  R{ev.round} · {ev.event} ({ev.country})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => runPredict(selectedYear, selectedEvent)}
            disabled={loading || !selectedEvent}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#e10600] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#e10600]/20 transition hover:bg-[#c80500] disabled:opacity-50 cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Predict Race
          </button>
        </div>

        {prediction?.race && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-zinc-800/80 pt-3 text-xs text-zinc-300">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1 border border-zinc-800">
              <MapPin className="h-3.5 w-3.5 text-[#e10600]" />
              {prediction.race.track_type}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1 border border-zinc-800">
              <Thermometer className="h-3.5 w-3.5 text-amber-400" />
              Air {prediction.race.air_temp}°C · Track {prediction.race.track_temp}°C
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1 border border-zinc-800">
              <CloudRain className="h-3.5 w-3.5 text-sky-400" />
              Rain Chance: {Math.round(prediction.race.rain_chance * 100)}%
            </span>
            <span className="ml-auto font-mono text-[11px] text-zinc-500">
              Engine: {prediction.model_type}
            </span>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading && !prediction && (
        <div className="flex items-center justify-center rounded-2xl border border-zinc-800 bg-[#111116] py-16 text-sm text-zinc-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#e10600]" />
          Running XGBoost race simulation...
        </div>
      )}

      {prediction && (
        <>
          {/* Predicted Podium Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {prediction.podium.map((drv, i) => (
              <PodiumCard key={drv.driver_code} driver={drv} rank={i + 1} />
            ))}
          </div>

          {/* What-If Grid Simulator */}
          <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#e10600]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                  What-If Grid Penalty Simulator
                </h3>
              </div>
              {whatIfLoading && <span className="text-xs text-zinc-400">Recalculating...</span>}
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
              <div className="space-y-3 lg:col-span-5">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Select Driver</label>
                  <select
                    value={whatIfDriver}
                    onChange={(e) => setWhatIfDriver(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-[#e10600]"
                  >
                    {(prediction.all_drivers || []).map((d) => (
                      <option key={d.driver_code} value={d.driver_code}>
                        {d.driver_code} · {d.driver_name} (Actual Grid P{d.grid_pos})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-zinc-400">Simulated Starting Grid</span>
                    <span className="font-mono text-sm font-bold text-[#ff4d47]">P{whatIfGrid}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    value={whatIfGrid}
                    onChange={(e) => setWhatIfGrid(Number(e.target.value))}
                    className="w-full accent-[#e10600] cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-zinc-500">
                    <span>P1 (Pole)</span>
                    <span>P10</span>
                    <span>P20</span>
                  </div>
                </div>
              </div>

              {whatIfResult && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">Grid Change</div>
                    <div className="mt-1 font-mono text-sm font-bold text-white">
                      P{whatIfResult.original_grid} → <span className="text-[#ff4d47]">P{whatIfResult.new_grid}</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">Pred Finish</div>
                    <div className="mt-1 font-mono text-sm font-bold text-white">
                      P{whatIfResult.original.predicted_pos} → <span className="text-[#ff4d47]">P{whatIfResult.updated.predicted_pos}</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">Podium Chance</div>
                    <div className="mt-1 font-mono text-sm font-bold text-emerald-400">
                      {whatIfResult.original.podium_prob}% → {whatIfResult.updated.podium_prob}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">Win Chance</div>
                    <div className="mt-1 font-mono text-sm font-bold text-sky-400">
                      {whatIfResult.original.win_prob}% → {whatIfResult.updated.win_prob}%
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Predicted Top 10 Table */}
          <PredictionTable rows={prediction.top10} />

          {/* Top 5 Probability Bars */}
          <ProbabilityBar drivers={prediction.top5_probabilities} />
        </>
      )}
    </div>
  )
}
