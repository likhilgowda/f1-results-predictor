import React, { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { RefreshCw, Cpu, Loader2, CheckCircle2 } from 'lucide-react'

export default function ModelInsights() {
  const [info, setInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [retraining, setRetraining] = useState(false)
  const [statusMsg, setStatusMsg] = useState(null)

  const loadInfo = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/model-info')
      if (!res.ok) throw new Error('Failed to load model metrics')
      setInfo(await res.json())
    } catch (err) {
      setStatusMsg(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInfo()
  }, [])

  const handleRetrain = async () => {
    setRetraining(true)
    setStatusMsg(null)
    try {
      const res = await fetch('/api/train', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force_rebuild_data: false }),
      })
      if (!res.ok) throw new Error('Retrain failed')
      const data = await res.json()
      setInfo(data)
      setStatusMsg('Model retrained and saved to /models/model.pkl.')
    } catch (err) {
      setStatusMsg(err.message)
    } finally {
      setRetraining(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-zinc-800 bg-[#111116] py-16 text-sm text-zinc-400">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#e10600]" />
        Loading ML model metrics...
      </div>
    )
  }

  const m = info?.metrics || {}

  return (
    <div className="space-y-6">
      {/* Header + Retrain */}
      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#e10600]" />
            <h2 className="text-base font-extrabold text-white">
              {info?.model_type || 'XGBoost'} Race Prediction Engine
            </h2>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Trained on {m.train_years} ({m.training_races} races, {m.training_samples} driver-races) · Tested out-of-sample on {m.test_year} ({m.test_races} races, {m.test_samples} driver-races)
          </p>
        </div>

        <button
          type="button"
          onClick={handleRetrain}
          disabled={retraining}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#e10600] px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#e10600]/20 hover:bg-[#c80500] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${retraining ? 'animate-spin' : ''}`} />
          {retraining ? 'Retraining...' : 'Retrain Model'}
        </button>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          {statusMsg}
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Dataset Size</div>
          <div className="mt-2 font-mono text-2xl font-black text-white">{m.total_dataset_races} Races</div>
          <div className="mt-1 text-xs text-zinc-500">{m.total_dataset_samples} driver-races (2018–2024)</div>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Position MAE (2023)</div>
          <div className="mt-2 font-mono text-2xl font-black text-[#ff4d47]">{m.mae} pos</div>
          <div className="mt-1 text-xs text-zinc-500">Mean Absolute Error on test set</div>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Top 3 Accuracy</div>
          <div className="mt-2 font-mono text-2xl font-black text-emerald-400">{m.top3_accuracy}%</div>
          <div className="mt-1 text-xs text-zinc-500">Binary classifier acc: {m.top3_binary_accuracy}%</div>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Winner Accuracy</div>
          <div className="mt-2 font-mono text-2xl font-black text-sky-400">{m.winner_accuracy}%</div>
          <div className="mt-1 text-xs text-zinc-500">Exact P1 race winner on 2023</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Feature Importance */}
        <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
          <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-zinc-200">
            Feature Importance (% Contribution)
          </h3>
          <div className="h-96 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={(info?.feature_importance || []).slice(0, 10)}
                layout="vertical"
                margin={{ top: 5, right: 25, bottom: 5, left: 25 }}
              >
                <CartesianGrid stroke="#27272a" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" unit="%" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={160}
                  tick={{ fill: '#e4e4e7', fontSize: 11 }}
                />
                <Tooltip
                  formatter={(v) => [`${v}%`, 'Importance']}
                  contentStyle={{ backgroundColor: '#09090b', borderColor: '#3f3f46', borderRadius: '10px', fontSize: '12px' }}
                />
                <Bar dataKey="importance" fill="#e10600" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Learning Curve */}
        <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-5 shadow-xl">
          <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-zinc-200">
            Learning Curve (Train vs 2023 Validation MAE)
          </h3>
          <div className="h-96 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={info?.learning_curve || []} margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                <XAxis dataKey="samples" tick={{ fill: '#a1a1aa', fontSize: 11 }} label={{ value: 'Training Samples', position: 'bottom', fill: '#71717a', fontSize: 11 }} />
                <YAxis tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#09090b', borderColor: '#3f3f46', borderRadius: '10px', fontSize: '12px' }}
                />
                <Line type="monotone" dataKey="train_mae" name="Train MAE" stroke="#22c55e" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="val_mae" name="2023 Test MAE" stroke="#e10600" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}
