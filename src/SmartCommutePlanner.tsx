import { useEffect, useState } from 'react'
import { ArrowRight, BriefcaseBusiness, Clock, Plus, RefreshCw, Trash2, X } from 'lucide-react'

type WeatherProp = {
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

type Props = {
  onBack: () => void
  weather: WeatherProp
}

type Profile = {
  id: string
  name: string
  origin: string
  destination: string
  travel_mode: 'walking' | 'bicycle' | 'motorcycle' | 'car' | 'public_transport'
  duration_minutes: number
  arrival_buffer_minutes: number
  direction: 'outbound' | 'return'
  required_time: string
  days_of_week: string[]
  notes?: string
}

type CommuteWindow = {
  departure_start: string
  departure_end: string
  arrival_estimate: string
  duration_minutes: number
  score: number
  status: 'Good' | 'Moderate' | 'Poor'
  explanation: string
  factors: string[]
}

type Recommendation = {
  profile_id: string
  profile_name: string
  direction: 'outbound' | 'return'
  best?: CommuteWindow | null
  alternatives: CommuteWindow[]
  required_time: string
  note: string
  generated_at: string
  forecast_fetched_at?: string | null
  stale_forecast: boolean
  route_weather_note: string
}

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const DAY_LABELS: Record<string, string> = {
  mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu',
  fri: 'Fri', sat: 'Sat', sun: 'Sun',
}
const MODES: { value: Profile['travel_mode']; label: string }[] = [
  { value: 'walking', label: 'Walking' },
  { value: 'bicycle', label: 'Bicycle' },
  { value: 'motorcycle', label: 'Motorcycle' },
  { value: 'car', label: 'Car' },
  { value: 'public_transport', label: 'Public transport' },
]

const emptyProfile: Profile = {
  id: '',
  name: '',
  origin: '',
  destination: '',
  travel_mode: 'walking',
  duration_minutes: 30,
  arrival_buffer_minutes: 0,
  direction: 'outbound',
  required_time: '',
  days_of_week: [],
}

export default function SmartCommutePlanner({ onBack, weather }: Props) {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [draft, setDraft] = useState<Profile>(emptyProfile)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    fetch('/api/planner/commute/profiles')
      .then(r => r.ok ? r.json() : { profiles: [] })
      .then(d => setProfiles(d.profiles || []))
      .catch(() => {})
  }, [])

  const persistProfiles = async (list: Profile[]) => {
    try {
      await fetch('/api/planner/commute/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profiles: list }),
      })
    } catch {
      setNotice('Could not save commute profiles.')
    }
  }

  const addProfile = () => {
    if (!draft.name.trim() || !draft.origin.trim() || !draft.destination.trim()
      || !draft.required_time || draft.duration_minutes < 5) {
      setNotice('Fill in name, origin, destination, required time, and duration (min 5).')
      return
    }
    const profile: Profile = { ...draft, id: `cp-${Date.now()}` }
    const next = [...profiles, profile]
    setProfiles(next)
    setDraft(emptyProfile)
    setNotice('')
    persistProfiles(next)
  }

  const removeProfile = (id: string) => {
    const next = profiles.filter(p => p.id !== id)
    setProfiles(next)
    if (activeId === id) { setActiveId(null); setRecommendation(null) }
    persistProfiles(next)
  }

  const toggleDay = (d: string) => {
    setDraft(c => ({
      ...c,
      days_of_week: c.days_of_week.includes(d)
        ? c.days_of_week.filter(x => x !== d)
        : [...c.days_of_week, d],
    }))
  }

  const generate = async (profile: Profile) => {
    if (!weather?.latitude || !weather?.longitude) {
      setNotice('Choose a location first so we can use its live hourly forecast.')
      return
    }
    setActiveId(profile.id)
    setLoading(true)
    setNotice('')
    setRecommendation(null)
    try {
      const fc = await fetch(`/api/weather/forecast?latitude=${weather.latitude}&longitude=${weather.longitude}`)
      if (!fc.ok) throw new Error('Forecast request failed')
      const forecast = await fc.json()
      const airByTime = forecast.air_quality_hourly || []
      const hours = forecast.hourly
        .filter((h: any) => !h.is_observed)
        .slice(0, 24)
        .map((h: any) => {
          const air = airByTime.find((a: any) => a.time === h.time)
          return {
            time: h.time,
            temperature: h.temperature,
            humidity: h.humidity,
            wind_kph: h.wind_kph,
            precipitation_probability: h.precipitation_probability,
            precipitation: h.precipitation,
            condition: h.condition,
            visibility_km: h.visibility_km,
            european_aqi: air?.european_aqi ?? null,
            pm2_5: air?.pm2_5 ?? null,
          }
        })

      const r = await fetch('/api/planner/commute/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: 'local-user',
          date: new Date().toISOString().slice(0, 10),
          profile,
          hourly: hours,
          forecast_fetched_at: forecast.timestamp,
        }),
      })
      if (!r.ok) throw new Error('Recommendation failed')
      const data = await r.json()
      setRecommendation(data)
    } catch (e: any) {
      setNotice(e.message || 'Could not generate a recommendation.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <header className="ww-pagehead">
        <div>
          <p className="ww-eyebrow">Smart Commute Planner</p>
          <h2 className="ww-title">The best time to leave</h2>
          <p className="ww-lede">
            Evaluate departure windows for a journey based on weather through
            the entire trip. Does not touch your daily activity schedule.
          </p>
        </div>
        <button type="button" className="ww-btn ww-btn-ghost" onClick={onBack}>
          ← All planners
        </button>
      </header>

      {notice && <p className="ww-notice">{notice}</p>}

      {/* ── Profile list ─────────────────────────────────────────── */}
      {profiles.length > 0 && (
        <section className="ww-card">
          <div className="ww-card-h">
            <div>
              <h3 className="ww-h3">Your commute profiles</h3>
              <p className="ww-sub">Click one to evaluate departure windows.</p>
            </div>
          </div>
          <ul className="ww-commute-list">
            {profiles.map(p => (
              <li key={p.id} className={'ww-commute-item' + (activeId === p.id ? ' is-active' : '')}>
                <div className="ww-commute-item-main">
                  <b>{p.name}</b>
                  <span className="ww-commute-item-route">
                    {p.origin} → {p.destination}
                  </span>
                  <span className="ww-commute-item-meta">
                    {p.direction === 'outbound' ? 'Arrive by' : 'Leave after'} {p.required_time}
                    {' · '}
                    {p.duration_minutes} min · {p.travel_mode.replace('_', ' ')}
                    {p.arrival_buffer_minutes > 0 && ` · ${p.arrival_buffer_minutes} min buffer`}
                  </span>
                </div>
                <div className="ww-commute-item-actions">
                  <button type="button" className="ww-btn ww-btn-solid"
                    onClick={() => generate(p)} disabled={loading}>
                    {loading && activeId === p.id ? 'Evaluating…' : 'Find best departure'}
                    <ArrowRight size={14} />
                  </button>
                  <button type="button" className="ww-remove" onClick={() => removeProfile(p.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Recommendation ───────────────────────────────────────── */}
      {recommendation && (
        <section className="ww-card ww-commute-reco">
          <div className="ww-card-h">
            <div>
              <p className="ww-eyebrow">Recommendation</p>
              <h3 className="ww-h3">{recommendation.profile_name}</h3>
              <p className="ww-sub">{recommendation.note}</p>
            </div>
            <span className={'ww-pill ww-tone-' + tone(recommendation.best?.status)}>
              {recommendation.best?.status || 'Unavailable'}
            </span>
          </div>

          {recommendation.best ? (
            <div className="ww-commute-best">
              <p className="ww-eyebrow">Recommended departure</p>
              <p className="ww-commute-best-window">
                {recommendation.best.departure_start} – {recommendation.best.departure_end}
              </p>
              <p className="ww-commute-best-arrival">
                <Clock size={13} /> Arrives about {recommendation.best.arrival_estimate}
                {' · '} {recommendation.best.duration_minutes} min journey
              </p>
              <p className="ww-commute-best-why">{recommendation.best.explanation}</p>
              {recommendation.best.factors.length > 0 && (
                <ul className="ww-commute-best-factors">
                  {recommendation.best.factors.map((f, i) => <li key={i}>{f}</li>)}
                </ul>
              )}
            </div>
          ) : (
            <p className="ww-sub">No departure window could be evaluated.</p>
          )}

          {recommendation.alternatives.length > 0 && (
            <div className="ww-commute-alts">
              <h4 className="ww-eyebrow">Alternatives</h4>
              <ul>
                {recommendation.alternatives.map((w, i) => (
                  <li key={i}>
                    <span className="ww-commute-alt-time">
                      {w.departure_start} – {w.departure_end}
                    </span>
                    <span className={'ww-pill ww-tone-' + tone(w.status)}>{w.status}</span>
                    <span className="ww-commute-alt-note">{w.explanation}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="ww-foot">{recommendation.route_weather_note}</p>
        </section>
      )}

      {/* ── New profile form ─────────────────────────────────────── */}
      <section className="ww-card">
        <div className="ww-card-h">
          <div>
            <h3 className="ww-h3">New commute profile</h3>
            <p className="ww-sub">Saved on this device. Reusable for recurring journeys.</p>
          </div>
        </div>

        <div className="ww-grid2">
          <label className="ww-field">
            <span>Journey name</span>
            <input value={draft.name} placeholder="e.g. Home to College"
              onChange={e => setDraft(c => ({ ...c, name: e.target.value }))} />
          </label>
          <label className="ww-field">
            <span>Travel mode</span>
            <select value={draft.travel_mode}
              onChange={e => setDraft(c => ({ ...c, travel_mode: e.target.value as Profile['travel_mode'] }))}>
              {MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </label>
        </div>

        <div className="ww-grid2" style={{ marginTop: 12 }}>
          <label className="ww-field">
            <span>Origin</span>
            <input value={draft.origin} placeholder="e.g. Home"
              onChange={e => setDraft(c => ({ ...c, origin: e.target.value }))} />
          </label>
          <label className="ww-field">
            <span>Destination</span>
            <input value={draft.destination} placeholder="e.g. College"
              onChange={e => setDraft(c => ({ ...c, destination: e.target.value }))} />
          </label>
        </div>

        <div className="ww-grid3" style={{ marginTop: 12 }}>
          <label className="ww-field">
            <span>Direction</span>
            <select value={draft.direction}
              onChange={e => setDraft(c => ({ ...c, direction: e.target.value as 'outbound' | 'return' }))}>
              <option value="outbound">Outbound (must arrive by)</option>
              <option value="return">Return (can leave after)</option>
            </select>
          </label>
          <label className="ww-field">
            <span>{draft.direction === 'outbound' ? 'Arrive by' : 'Leave after'}</span>
            <input type="time" value={draft.required_time}
              onChange={e => setDraft(c => ({ ...c, required_time: e.target.value }))} />
          </label>
          <label className="ww-field">
            <span>Duration (min)</span>
            <input type="number" min={5} max={360} value={draft.duration_minutes}
              onChange={e => setDraft(c => ({ ...c, duration_minutes: Number(e.target.value) }))} />
          </label>
        </div>

        {draft.direction === 'outbound' && (
          <label className="ww-field" style={{ marginTop: 12 }}>
            <span>Arrival buffer (minutes before the deadline)</span>
            <input type="number" min={0} max={120} value={draft.arrival_buffer_minutes}
              onChange={e => setDraft(c => ({ ...c, arrival_buffer_minutes: Number(e.target.value) }))} />
          </label>
        )}

        <div className="ww-dap-days" style={{ marginTop: 14 }}>
          {DAYS.map(d => (
            <button key={d} type="button"
              className={'ww-dap-day' + (draft.days_of_week.includes(d) ? ' is-on' : '')}
              onClick={() => toggleDay(d)}>
              {DAY_LABELS[d]}
            </button>
          ))}
        </div>

        <button type="button" className="ww-btn ww-btn-solid" style={{ marginTop: 16 }} onClick={addProfile}>
          <Plus size={14} /> Save commute profile
        </button>
      </section>
    </>
  )
}

function tone(status?: string) {
  if (status === 'Good') return 'good'
  if (status === 'Moderate') return 'warn'
  if (status === 'Poor') return 'bad'
  return 'neutral'
}