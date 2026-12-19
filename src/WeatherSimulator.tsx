import { useEffect, useState } from 'react'
import { ArrowRight, CalendarDays, RefreshCw, Trash2, X } from 'lucide-react'

type Props = {
  weather: {
    city: string
    latitude?: number
    longitude?: number
    temp: number | null
    feels: number | null
    condition: string
    humidity: number | null
    wind: number | null
    precip: number | null
    aqi?: string | null
  }
}

type Modification = {
  parameter: 'temperature' | 'humidity' | 'wind_speed' | 'cloud_cover' | 'rainfall' | 'visibility' | 'fog'
  start_time: string
  end_time: string
  value: number | string | boolean
}

type WeatherRow = {
  time: string
  original: Record<string, any>
  simulated: Record<string, any>
}

type ActivityDiff = {
  activity_id: string
  activity_name: string
  original_status: string
  original_time: string | null
  simulated_status: string
  simulated_time: string | null
  change: string
  original_reason?: string
  simulated_reason?: string
  original_score?: number
  simulated_score?: number
}

type PlanRow = {
  id: string
  title: string
  fixed: boolean
  original_time: string | null
  simulated_time: string | null
  change: string
}

type SimulationResult = {
  id: string
  date: string
  modifications: Modification[]
  summary: string
  weather_diff: WeatherRow[]
  activity_diffs: ActivityDiff[]
  plan_diff: { has_original: boolean; rows: PlanRow[]; note?: string; changed_count?: number }
  simulated_plan: any
  original_plan_exists: boolean
}

const PARAMETERS: { key: Modification['parameter']; label: string; unit: string; kind: 'number' | 'rain' | 'bool' }[] = [
  { key: 'temperature', label: 'Temperature', unit: '°C', kind: 'number' },
  { key: 'humidity', label: 'Humidity', unit: '%', kind: 'number' },
  { key: 'wind_speed', label: 'Wind speed', unit: 'km/h', kind: 'number' },
  { key: 'cloud_cover', label: 'Cloud cover', unit: '%', kind: 'number' },
  { key: 'rainfall', label: 'Rainfall', unit: '', kind: 'rain' },
  { key: 'visibility', label: 'Visibility', unit: 'km', kind: 'number' },
  { key: 'fog', label: 'Fog', unit: '', kind: 'bool' },
]

function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function validInterval(m: Modification): string | null {
  if (!m.start_time || !m.end_time) return 'Start and end time are required.'
  if (toMin(m.start_time) >= toMin(m.end_time)) return 'End time must be after start time.'
  if (m.parameter === 'humidity' || m.parameter === 'cloud_cover') {
    const v = Number(m.value)
    if (isNaN(v) || v < 0 || v > 100) return 'Must be between 0 and 100.'
  }
  if (m.parameter === 'temperature') {
    const v = Number(m.value)
    if (isNaN(v) || v < -60 || v > 60) return 'Temperature out of range.'
  }
  if (m.parameter === 'wind_speed' && (Number(m.value) < 0 || Number(m.value) > 200)) {
    return 'Wind out of range.'
  }
  return null
}

export default function WeatherSimulator({ weather }: Props) {
  const [availableDates, setAvailableDates] = useState<string[]>([])
  const [date, setDate] = useState<string>('')
  const [mods, setMods] = useState<Modification[]>([])
  const [enabledParams, setEnabledParams] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<SimulationResult | null>(null)
  const [applyConfirm, setApplyConfirm] = useState(false)

  useEffect(() => {
    if (!weather?.latitude || !weather?.longitude) return
    fetch(`/api/simulator-v2/available-dates?latitude=${weather.latitude}&longitude=${weather.longitude}`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => {
        setAvailableDates(d.dates || [])
        if (d.dates && d.dates.length > 0) setDate(d.dates[0])
      })
      .catch(() => setError('Could not load forecast dates.'))
  }, [weather?.latitude, weather?.longitude])

  const toggleParam = (key: string) => {
    setEnabledParams(prev => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
        setMods(ms => ms.filter(m => m.parameter !== key))
      } else {
        next.add(key)
        setMods(ms => [...ms, {
          parameter: key as Modification['parameter'],
          start_time: '09:00',
          end_time: '12:00',
          value: key === 'rainfall' ? 'moderate' : key === 'fog' ? true : 0,
        }])
      }
      return next
    })
  }

  const addInterval = (key: Modification['parameter']) => {
    setMods(ms => [...ms, {
      parameter: key,
      start_time: '12:00',
      end_time: '15:00',
      value: key === 'rainfall' ? 'moderate' : key === 'fog' ? true : 0,
    }])
  }

  const updateMod = (i: number, patch: Partial<Modification>) => {
    setMods(ms => ms.map((m, idx) => idx === i ? { ...m, ...patch } : m))
  }

  const removeMod = (i: number) => {
    setMods(ms => ms.filter((_, idx) => idx !== i))
  }

  const resetParam = (key: string) => {
    setMods(ms => ms.filter(m => m.parameter !== key))
    setEnabledParams(prev => {
      const next = new Set(prev)
      next.delete(key)
      return next
    })
  }

  const resetAll = () => {
    setMods([])
    setEnabledParams(new Set())
    setResult(null)
    setError('')
  }

  const run = async () => {
    if (!date) { setError('Select a date.'); return }
    if (mods.length === 0) { setError('Enable and configure at least one weather parameter.'); return }
    for (const m of mods) {
      const err = validInterval(m)
      if (err) { setError(`${m.parameter}: ${err}`); return }
    }
    // Overlap check per parameter
    const byParam: Record<string, Modification[]> = {}
    for (const m of mods) {
      (byParam[m.parameter] = byParam[m.parameter] || []).push(m)
    }
    for (const [key, list] of Object.entries(byParam)) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j]
          if (toMin(a.start_time) < toMin(b.end_time) && toMin(b.start_time) < toMin(a.end_time)) {
            setError(`${key}: intervals overlap.`)
            return
          }
        }
      }
    }

    setLoading(true); setError(''); setResult(null)
    try {
      const r = await fetch('/api/simulator-v2/scenario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: 'local-user',
          latitude: weather.latitude,
          longitude: weather.longitude,
          date,
          modifications: mods,
          activity_preferences: {},  // defaults from engine
        }),
      })
      if (!r.ok) {
        const body = await r.json().catch(() => ({}))
        throw new Error(body.detail || `HTTP ${r.status}`)
      }
      const data: SimulationResult = await r.json()
      setResult(data)
    } catch (e: any) {
      setError(e.message || 'Simulation failed.')
    } finally {
      setLoading(false)
    }
  }

  const applySimulatedPlan = async () => {
    if (!result) return
    try {
      const r = await fetch('/api/simulator-v2/apply-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'local-user', simulation_id: result.id }),
      })
      if (!r.ok) throw new Error()
      setApplyConfirm(false)
      setError('')
      // Re-fetch or show success — simple approach: replace the result with a note
      setResult({ ...result, summary: result.summary + '  Your daily plan has been updated.' })
    } catch {
      setError('Could not apply the simulated plan.')
    }
  }

  const changeType = (c: string) =>
    c === 'improved' || c === 'newly_suitable' ? 'good'
    : c === 'worsened' || c === 'no_longer_suitable' ? 'bad'
    : c === 'moved' ? 'warn'
    : 'neutral'

  const changeLabel = (c: string) => ({
    improved: 'Improved',
    worsened: 'Worsened',
    moved: 'Time changed',
    newly_suitable: 'Newly suitable',
    no_longer_suitable: 'No longer suitable',
    unchanged: 'Unchanged',
    removed: 'Removed',
    added: 'Added',
    no_longer_scheduled: 'No longer scheduled',
    newly_scheduled: 'Newly scheduled',
  } as Record<string, string>)[c] || c

  return (
    <>
      <header className="ww-pagehead">
        <div>
          <p className="ww-eyebrow">What if?</p>
          <h2 className="ww-title">Change weather, see the impact</h2>
          <p className="ww-lede">
            Change weather conditions and discover how they could affect your
            activities and daily plans.
          </p>
        </div>
      </header>

      {error && <p role="alert" className="ww-notice">{error}</p>}

      {/* ── Stage 1: Date ─────────────────────────────────────── */}
      <section className="ww-card">
        <div className="ww-card-h">
          <div>
            <h3 className="ww-h3">1. Select a date</h3>
            <p className="ww-sub">Only dates covered by the live forecast can be simulated.</p>
          </div>
        </div>
        <div className="ww-wi-date-row">
          {availableDates.slice(0, 3).map((d, i) => (
            <button key={d} type="button"
              className={'ww-wi-date-btn' + (date === d ? ' is-active' : '')}
              onClick={() => { setDate(d); setResult(null) }}>
              <CalendarDays size={14} /> {i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d}
            </button>
          ))}
          <input type="date" value={date}
            min={availableDates[0] || undefined}
            max={availableDates[availableDates.length - 1] || undefined}
            onChange={e => { setDate(e.target.value); setResult(null) }}
            className="ww-wi-date-input" />
        </div>
        {availableDates.length > 0 && (
          <p className="ww-foot">
            Available: {availableDates[0]} → {availableDates[availableDates.length - 1]}
          </p>
        )}
      </section>

      {/* ── Stage 2: Weather parameters ───────────────────────── */}
      <section className="ww-card">
        <div className="ww-card-h">
          <div>
            <h3 className="ww-h3">2. Modify weather conditions</h3>
            <p className="ww-sub">Enable only the parameters you want to change.</p>
          </div>
          {mods.length > 0 && (
            <button type="button" className="ww-btn ww-btn-ghost" onClick={resetAll}>
              <RefreshCw size={13} /> Reset all
            </button>
          )}
        </div>

        {PARAMETERS.map(p => {
          const enabled = enabledParams.has(p.key)
          const intervals = mods.filter(m => m.parameter === p.key)
          return (
            <div key={p.key} className={'ww-wi-param' + (enabled ? ' is-enabled' : '')}>
              <div className="ww-wi-param-head">
                <label className="ww-wi-param-toggle">
                  <input type="checkbox" checked={enabled}
                    onChange={() => toggleParam(p.key)} />
                  <span><b>{p.label}</b> {p.unit && <em>({p.unit})</em>}</span>
                </label>
                {enabled && intervals.length > 0 && (
                  <button type="button" className="ww-btn ww-btn-link" onClick={() => resetParam(p.key)}>
                    Reset {p.label.toLowerCase()}
                  </button>
                )}
              </div>

              {enabled && (
                <div className="ww-wi-param-body">
                  {intervals.map((m) => {
                    const idx = mods.findIndex(x => x === m)
                    return (
                      <div key={idx} className="ww-wi-interval">
                        <input type="time" value={m.start_time}
                          onChange={e => updateMod(idx, { start_time: e.target.value })} />
                        <span>→</span>
                        <input type="time" value={m.end_time}
                          onChange={e => updateMod(idx, { end_time: e.target.value })} />
                        {p.kind === 'rain' ? (
                          <select value={String(m.value)}
                            onChange={e => updateMod(idx, { value: e.target.value })}>
                            <option value="none">No rain</option>
                            <option value="light">Light rain</option>
                            <option value="moderate">Moderate rain</option>
                            <option value="heavy">Heavy rain</option>
                          </select>
                        ) : p.kind === 'bool' ? (
                          <label className="ww-wi-bool">
                            <input type="checkbox" checked={Boolean(m.value)}
                              onChange={e => updateMod(idx, { value: e.target.checked })} />
                            <span>Foggy</span>
                          </label>
                        ) : (
                          <input type="number" value={Number(m.value)}
                            onChange={e => updateMod(idx, { value: Number(e.target.value) })} />
                        )}
                        <button type="button" className="ww-remove"
                          onClick={() => removeMod(idx)} aria-label="Remove interval">
                          <X size={13} />
                        </button>
                      </div>
                    )
                  })}
                  <button type="button" className="ww-btn ww-btn-link"
                    onClick={() => addInterval(p.key)}>
                    + Add interval
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </section>

      {/* ── Stage 3: Run ──────────────────────────────────────── */}
      <section className="ww-card">
        <div className="ww-card-h">
          <div>
            <h3 className="ww-h3">3. Run simulation</h3>
            <p className="ww-sub">
              {mods.length === 0
                ? 'Enable at least one parameter above.'
                : `${mods.length} interval${mods.length === 1 ? '' : 's'} configured.`}
            </p>
          </div>
        </div>
        <button type="button" className="ww-btn ww-btn-solid"
          onClick={run} disabled={loading || mods.length === 0 || !date}>
          {loading ? 'Running simulation…' : 'Run simulation'} <ArrowRight size={14} />
        </button>
      </section>

      {/* ── Results ───────────────────────────────────────────── */}
      {result && (
        <>
          <section className="ww-card">
            <div className="ww-card-h">
              <div>
                <p className="ww-eyebrow">Simulation summary</p>
                <h3 className="ww-h3">{result.date}</h3>
              </div>
            </div>
            <p className="ww-explain">{result.summary}</p>
            <p className="ww-foot">
              Simulated conditions are hypothetical. Actual weather has not changed.
            </p>
          </section>

          <section className="ww-card">
            <div className="ww-card-h">
              <div>
                <h3 className="ww-h3">Actual vs simulated weather</h3>
              </div>
            </div>
            <div className="ww-wi-diff">
              <div className="ww-wi-diff-head">
                <span>Time</span>
                <span>Actual forecast</span>
                <span>Simulated</span>
              </div>
              {result.weather_diff.map(row => (
                <div key={row.time} className="ww-wi-diff-row">
                  <span className="ww-wi-diff-time">{row.time.slice(11, 16)}</span>
                  <span className="ww-wi-diff-orig">
                    {row.original.temperature}°C · {row.original.humidity}% · {row.original.precipitation_probability}% rain · {row.original.wind_kph} km/h
                  </span>
                  <span className="ww-wi-diff-sim">
                    {row.simulated.temperature}°C · {row.simulated.humidity}% · {row.simulated.precipitation_probability}% rain · {row.simulated.wind_kph} km/h
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="ww-card">
            <div className="ww-card-h">
              <div>
                <h3 className="ww-h3">Updated activity recommendations</h3>
              </div>
            </div>
            <div className="ww-wi-act-list">
              {result.activity_diffs.map(a => (
                <div key={a.activity_id} className={'ww-wi-act-row is-' + changeType(a.change)}>
                  <div className="ww-wi-act-h">
                    <b>{a.activity_name}</b>
                    <span className={'ww-wi-tag ww-tone-' + changeType(a.change)}>
                      {changeLabel(a.change)}
                    </span>
                  </div>
                  <div className="ww-wi-act-times">
                    <span>Original: {a.original_status} {a.original_time ? `· ${a.original_time}` : ''}</span>
                    <span>Simulated: {a.simulated_status} {a.simulated_time ? `· ${a.simulated_time}` : ''}</span>
                  </div>
                  {a.simulated_reason && a.change !== 'unchanged' && (
                    <p className="ww-wi-act-reason">{a.simulated_reason}</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {result.plan_diff.has_original && result.plan_diff.rows.length > 0 && (
            <section className="ww-card">
              <div className="ww-card-h">
                <div>
                  <h3 className="ww-h3">How your daily plan changes</h3>
                  <p className="ww-sub">Original saved plan vs simulated plan.</p>
                </div>
              </div>
              <div className="ww-wi-plan-list">
                {result.plan_diff.rows.map(r => (
                  <div key={r.id} className={'ww-wi-plan-row is-' + (r.change === 'unchanged' ? 'unchanged' : 'changed')}>
                    <div>
                      <b>{r.title}</b>
                      {r.fixed && <span className="ww-wi-plan-fixed">Fixed</span>}
                    </div>
                    <div className="ww-wi-plan-times">
                      <span>Original: {r.original_time || '—'}</span>
                      <span>→</span>
                      <span>Simulated: {r.simulated_time || '—'}</span>
                    </div>
                    <span className={'ww-wi-tag ww-tone-' + (r.change === 'unchanged' ? 'neutral' : 'warn')}>
                      {changeLabel(r.change)}
                    </span>
                  </div>
                ))}
              </div>

              {!applyConfirm ? (
                <button type="button" className="ww-btn ww-btn-ghost"
                  onClick={() => setApplyConfirm(true)}>
                  Apply simulated plan
                </button>
              ) : (
                <div className="ww-wi-confirm">
                  <p className="ww-warnbox">
                    <b>Replace your saved plan for {result.date}?</b> Your original plan will be
                    overwritten with the simulated schedule. The real weather forecast is not
                    affected.
                  </p>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button type="button" className="ww-btn ww-btn-solid" onClick={applySimulatedPlan}>
                      Yes, replace the plan
                    </button>
                    <button type="button" className="ww-btn ww-btn-ghost"
                      onClick={() => setApplyConfirm(false)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {!result.original_plan_exists && (
            <section className="ww-card">
              <p className="ww-sub">
                {result.plan_diff.note || 'No saved daily plan for this date. Generate one in the Daily Activity Planner to see plan changes here.'}
              </p>
            </section>
          )}
        </>
      )}
    </>
  )
}