import React, { useEffect, useState } from 'react'
import { Flag, Target, History, UserCheck, Cpu } from 'lucide-react'
import Predict from './pages/Predict'
import Backtest from './pages/Backtest'
import DriverInsight from './pages/DriverInsight'
import ModelInsights from './pages/ModelInsights'

const NAV_TABS = [
  { id: 'predict', label: 'Predict', icon: Target },
  { id: 'backtest', label: 'Backtest', icon: History },
  { id: 'driver', label: 'Driver Insight', icon: UserCheck },
  { id: 'model', label: 'Model Insights', icon: Cpu },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('predict')
  const [eventsByYear, setEventsByYear] = useState({})
  const [selectedYear, setSelectedYear] = useState(2023)
  const [selectedEvent, setSelectedEvent] = useState('Austrian Grand Prix')

  useEffect(() => {
    fetch('/api/events')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.events_by_year) return
        setEventsByYear(data.events_by_year)
        const yrEvents = data.events_by_year[2023] || []
        const austria = yrEvents.find((e) => e.event.toLowerCase().includes('austrian'))
        if (austria) {
          setSelectedYear(2023)
          setSelectedEvent(austria.event)
        } else if (yrEvents.length > 0) {
          setSelectedEvent(yrEvents[0].event)
        }
      })
      .catch(() => {})
  }, [])

  const handleYearChange = (yr) => {
    setSelectedYear(yr)
    const evs = eventsByYear[yr] || []
    if (evs.length > 0) {
      const same = evs.find((e) => e.event === selectedEvent)
      setSelectedEvent(same ? same.event : evs[0].event)
    }
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#0c0c0f]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e10600] text-white shadow-lg shadow-[#e10600]/25">
              <Flag className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white">
                F1 RESULTS <span className="text-[#e10600]">PREDICTOR</span>
              </h1>
              <p className="text-[11px] text-zinc-400">
                XGBoost Race Forecaster · Trained on 2018–2024 FastF1 History
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap gap-1.5">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-[#e10600] text-white shadow-md shadow-[#e10600]/20'
                      : 'border border-zinc-800 bg-zinc-900/80 text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              )
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'predict' && (
          <Predict
            eventsByYear={eventsByYear}
            selectedYear={selectedYear}
            selectedEvent={selectedEvent}
            onYearChange={handleYearChange}
            onEventChange={setSelectedEvent}
          />
        )}
        {activeTab === 'backtest' && (
          <Backtest
            eventsByYear={eventsByYear}
            selectedYear={selectedYear}
            selectedEvent={selectedEvent}
            onYearChange={handleYearChange}
            onEventChange={setSelectedEvent}
          />
        )}
        {activeTab === 'driver' && (
          <DriverInsight
            eventsByYear={eventsByYear}
            selectedYear={selectedYear}
            selectedEvent={selectedEvent}
            onYearChange={handleYearChange}
            onEventChange={setSelectedEvent}
          />
        )}
        {activeTab === 'model' && <ModelInsights />}
      </main>
    </div>
  )
}
