import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, Bike, BriefcaseBusiness, CloudSun, Home, Shirt, Sparkles, Sun, Wind, X,
} from 'lucide-react'
import './modules.css'

type WeatherSummary = {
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

type ActivityDefinition = {
  id: string
  name: string
  category: string
  description: string
}

type ActivityWindow = {
  time?: string
  time_window: string
  status: string
  score: number
  reasons: string[]
  weather: Record<string, number | string | null>
  duration_range_hours?: { min: number; max: number }
  rain_risk_percent?: number | null
  journey_forecast?: {
    forecast_hours_available: number
    max_rain_probability: number | null
    min_visibility_km: number | null
    max_wind_kph: number | null
  }
}

type ActivityResult = {
  activity: ActivityDefinition
  forecast_updated_at?: string
  source?: { weather?: string; air_quality?: string | null }
  status: string
  confidence: string
  reasons: string[]
  windows: ActivityWindow[]
  alternatives: ActivityWindow[]
  current_conditions: Record<string, number | string | null>
  limitations: string[]
  laundry_estimate?: {
    duration_range_hours: { min: number; max: number } | null
    drying_location?: string
    best_drying_window: string | null
    start_washing_at: string | null
    rain_risk_percent: number | null
    assumption: string
    fabric_estimates?: { fabric: string; duration_range_hours: { min: number; max: number } }[]
    location_suitability?: Record<string, { status: string; eligible: boolean; reason: string }>
  }
  commute_context?: {
    transport_mode: string
    usual_departure_time: string | null
    user_reported_normal_duration_minutes: number | null
    flexible_departure: boolean
    live_traffic_available: boolean
  }
  departure_comparison?: {
    usual_departure_time: string
    usual_departure_status: string
    recommended_departure_window: string
    normal_duration_minutes: number | null
  }
  activity_context?: {
    type: string
    user_planned_duration_minutes: number
    intensity: string
  }
  traffic_flow?: {
    current_speed_kmph: number | null
    free_flow_speed_kmph: number | null
    congestion_ratio: number | null
    traffic_risk_level: string
    data_source: string
    reasons: string[]
  }
}

type Props = {
  weather: WeatherSummary
  healthMode: boolean
  setHealthMode: (value: boolean) => void
  onActivityChange: (id: string) => void
}

const initialPreferences: Record<string, any> = {
  fabric: 'cotton',
  load_kg: 5,
  indoor: false,
  direct_sun: null,
  fan_available: false,
  transport_mode: 'walking',
  normal_travel_duration_minutes: 30,
  exercise_type: 'walking',
  duration_minutes: 30,
  intensity: 'moderate',
  sensitivity: 'none',
  indoor_temperature: null,
  indoor_humidity: null,
}

const iconByActivity: Record<string, any> = {
  laundry: Shirt,
  commute: BriefcaseBusiness,
  exercise: Bike,
  morning: Sun,
  'home-care': Home,
  condensation: CloudSun,
  health: Activity,
  outdoor: Wind,
}

function tone(status?: string): 'good' | 'warn' | 'bad' | 'neutral' {
  if (status === 'Good') return 'good'
  if (status === 'Moderate') return 'warn'
  if (status === 'Poor') return 'bad'
  return 'neutral'
}

function headline(status?: string) {
  if (status === 'Good') return 'Good time for'
  if (status === 'Moderate') return 'Workable, with care'
  if (status === 'Poor') return 'Best to wait'
  return 'No data for'
}

function bestTimeLabel(period: string, w?: ActivityWindow) {
  if (!w?.time_window) return 'No suitable window'
  return period === 'next_7_days' && w.time
    ? `${w.time.slice(5, 10)} · ${w.time_window}`
    : w.time_window
}

/* ─────────────────────────────────────────────────────────────────────────
   Primitives
   ───────────────────────────────────────────────────────────────────────── */

function Stat({ label, value }: { label: string; value: any }) {
  return (
    <div className="ww-am-stat">
      <p>{label}</p>
      <b>{value}</b>
    </div>
  )
}

function Segmented<T extends string>({
  options, value, onChange, ariaLabel,
}: { options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void; ariaLabel: string }) {
  return (
    <div className="ww-am-seg" role="tablist" aria-label={ariaLabel}>
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className={'ww-am-seg-item' + (o.value === value ? ' is-active' : '')}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Timeline({ windows }: { windows: ActivityWindow[] }) {
  const statusByHour = useMemo(() => {
    const map: Record<number, string> = {}
    windows.forEach(w => {
      const h = Number(w.time?.slice(11, 13))
      if (Number.isInteger(h) && h >= 0 && h < 24 && !map[h]) map[h] = w.status
    })
    return map
  }, [windows])

  return (
    <div className="ww-am-timeline" role="img" aria-label="Recommended times across the day">
      <div className="ww-am-tl-bars">
        {Array.from({ length: 24 }, (_, hour) => {
          const status = statusByHour[hour]
          const t = status ? tone(status) : 'none'
          return (
            <span
              key={hour}
              className={`ww-am-tl-bar is-${t}`}
              style={{ '--i': hour } as any}
              title={status ? `${hour.toString().padStart(2, '0')}:00 — ${status}` : `${hour.toString().padStart(2, '0')}:00`}
            />
          )
        })}
      </div>
      <div className="ww-am-tl-axis" aria-hidden="true">
        <span>12 AM</span><span>6 AM</span><span>Noon</span><span>6 PM</span><span>12 AM</span>
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────────────────────────────────────
   Activity card — 4-up grid. Active card gets a quiet accent so the user
   can see which one the mini view below is describing.
   ───────────────────────────────────────────────────────────────────────── */
function ActivityCard({
  activity, result, active, loading, period, onSelect,
}: {
  activity: ActivityDefinition
  result?: ActivityResult
  active: boolean
  loading: boolean
  period: string
  onSelect: () => void
}) {
  const Icon = iconByActivity[activity.id] || Sparkles
  const best = result?.windows?.[0]
  const status = best?.status || result?.status || (loading ? '' : 'Unavailable')
  const t = tone(status)
  const time = !best ? '—' : bestTimeLabel(period, best)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={'ww-am-card' + (active ? ' is-active' : '')}
    >
      <span className="ww-am-card-ic"><Icon size={16} strokeWidth={1.3} /></span>
      <span className="ww-am-card-name">{activity.name}</span>
      <span className={'ww-am-card-status ww-tone-' + t}>
        <i className="ww-am-dot" />{status || (loading ? 'Updating' : 'Unavailable')}
      </span>
      <span className="ww-am-card-time">{time}</span>
    </button>
  )
}

/* ─────────────────────────────────────────────────────────────────────────
   Detail modal — floats centered on every viewport. Backdrop click and
   Escape close. Focus trap + scroll lock + focus restore.
   ───────────────────────────────────────────────────────────────────────── */
function DetailModal({
  activity, result, activityId, period, preferences, healthMode, setHealthMode,
  updatePreference, onClose,
}: {
  activity: ActivityDefinition
  result: ActivityResult | null
  activityId: string
  period: string
  preferences: Record<string, any>
  healthMode: boolean
  setHealthMode: (v: boolean) => void
  updatePreference: (k: string, v: any) => void
  onClose: () => void
}) {
  const Icon = iconByActivity[activityId] || Sparkles
  const best = result?.windows?.[0]
  const status = best?.status || result?.status
  const t = tone(status)
  const dialogRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<Element | null>(null)

  useEffect(() => {
    previousFocus.current = document.activeElement
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
        if (!focusables.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    const focusTimer = window.setTimeout(() => {
      dialogRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }, 30)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.clearTimeout(focusTimer)
      if (previousFocus.current instanceof HTMLElement) previousFocus.current.focus()
    }
  }, [onClose])

  const c = result?.current_conditions || {}
  const facts: [string, any][] = [
    ['Temperature', c.temperature != null ? `${c.temperature}°C` : '—'],
    ['Feels like', c.feels_like != null ? `${c.feels_like}°C` : '—'],
    ['Humidity', c.humidity != null ? `${c.humidity}%` : '—'],
    ['Wind', c.wind_kph != null ? `${c.wind_kph} km/h` : '—'],
    ['Rain chance', c.precipitation_probability != null ? `${c.precipitation_probability}%` : '—'],
    ['Visibility', c.visibility_km != null ? `${c.visibility_km} km` : '—'],
    ['Air quality', c.european_aqi ?? '—'],
    ['PM2.5', c.pm2_5 != null ? `${c.pm2_5} µg/m³` : '—'],
    ['UV', c.uv_index ?? '—'],
    ['Dew point', c.dew_point != null ? `${c.dew_point}°C` : '—'],
    ['Cloud cover', c.cloud_cover != null ? `${c.cloud_cover}%` : '—'],
    ['Solar', c.solar_radiation_w_m2 != null ? `${c.solar_radiation_w_m2} W/m²` : '—'],
  ]

  const field = (label: string, node: any) => (
    <label className="ww-am-setting">
      <span>{label}</span>
      {node}
    </label>
  )

  let settingsBody: any
  if (activityId === 'laundry') {
    settingsBody = <>
      {field('Fabric', (
        <select value={preferences.fabric} onChange={e => updatePreference('fabric', e.target.value)}>
          <option value="cotton">Cotton</option><option value="synthetic">Synthetic</option>
          <option value="wool">Wool</option><option value="denim">Denim</option>
          <option value="linen">Linen</option><option value="mixed">Mixed fabrics</option>
          <option value="custom">Custom load</option>
        </select>
      ))}
      {field('Load (kg)', (
        <input type="number" min="0.5" max="15" step="0.5"
          value={preferences.load_kg}
          onChange={e => updatePreference('load_kg', Number(e.target.value))} />
      ))}
      {field('Drying location', (
        <select value={preferences.indoor ? 'indoor' : 'outdoor'}
          onChange={e => updatePreference('indoor', e.target.value === 'indoor')}>
          <option value="outdoor">Outdoors</option><option value="indoor">Indoors</option>
        </select>
      ))}
      {!preferences.indoor && field('Direct sunlight', (
        <select value={preferences.direct_sun === null ? 'unknown' : String(preferences.direct_sun)}
          onChange={e => updatePreference('direct_sun', e.target.value === 'unknown' ? null : e.target.value === 'true')}>
          <option value="unknown">Not sure</option><option value="true">Available</option><option value="false">Unavailable</option>
        </select>
      ))}
      {preferences.indoor && (
        <label className="ww-am-check">
          <input type="checkbox" checked={preferences.fan_available}
            onChange={e => updatePreference('fan_available', e.target.checked)} />
          <span>Fan or indoor drying assistance</span>
        </label>
      )}
    </>
  } else if (activityId === 'commute') {
    settingsBody = <>
      {field('Travel mode', (
        <select value={preferences.transport_mode} onChange={e => updatePreference('transport_mode', e.target.value)}>
          <option value="walking">Walking</option><option value="bicycle">Bicycle</option>
          <option value="two_wheeler">Two-wheeler</option><option value="car">Car</option>
          <option value="public_transport">Public transport</option>
        </select>
      ))}
      <p className="ww-am-foot">Recommendations are weather-based. Nearby live traffic is shown when available; without a route, it cannot provide a route-specific ETA.</p>
    </>
  } else if (activityId === 'exercise') {
    settingsBody = <>
      {field('Activity type', (
        <select value={preferences.exercise_type} onChange={e => updatePreference('exercise_type', e.target.value)}>
          <option value="walking">Walking</option><option value="running">Running</option>
          <option value="cycling">Cycling</option><option value="outdoor_workout">Outdoor gym/workout</option>
          <option value="yoga">Yoga or meditation</option><option value="recreation">Outdoor recreation</option>
        </select>
      ))}
      {field('Duration (minutes)', (
        <input type="number" min="5" max="240" value={preferences.duration_minutes}
          onChange={e => updatePreference('duration_minutes', Number(e.target.value))} />
      ))}
      {field('Intensity', (
        <select value={preferences.intensity} onChange={e => updatePreference('intensity', e.target.value)}>
          <option value="low">Low</option><option value="moderate">Moderate</option><option value="high">High</option>
        </select>
      ))}
    </>
  } else if (activityId === 'condensation') {
    settingsBody = <>
      {field('Indoor temperature (°C)', (
        <input type="number" value={preferences.indoor_temperature ?? ''}
          onChange={e => updatePreference('indoor_temperature', e.target.value === '' ? null : Number(e.target.value))}
          placeholder="Optional" />
      ))}
      {field('Indoor humidity (%)', (
        <input type="number" min="0" max="100" value={preferences.indoor_humidity ?? ''}
          onChange={e => updatePreference('indoor_humidity', e.target.value === '' ? null : Number(e.target.value))}
          placeholder="Optional" />
      ))}
      <p className="ww-am-foot">Without indoor readings, the module will not estimate condensation risk.</p>
    </>
  } else if (activityId === 'morning') {
    settingsBody = <p className="ww-am-foot">Morning windows use the local daylight period and actual hourly forecast. Bedroom temperature and sleep quality are not measured.</p>
  } else if (activityId === 'health') {
    settingsBody = <p className="ww-am-foot">Shows general weather, UV, and air-quality precautions for the selected location. No household profile or medical details are collected.</p>
  } else if (activityId === 'home-care') {
    settingsBody = <p className="ww-am-foot">Outdoor humidity alone cannot tell whether opening windows will lower indoor humidity. Recommendations account for rain, wind, outdoor air quality, and dew point where available.</p>
  } else {
    settingsBody = <p className="ww-am-foot">Recommendations use hourly rain, wind, temperature, and air-quality forecasts. No custom schedule is needed.</p>
  }

  return (
    <div
      ref={dialogRef}
      className="ww-am-modal"
      role="dialog"
      aria-label="Activity details"
    >
        <header className="ww-am-modal-head">
          <div className="ww-am-modal-head-l">
            <span className="ww-am-modal-ic"><Icon size={20} strokeWidth={1.2} /></span>
            <div>
              <p className="ww-am-eyebrow">Weather-based recommendation</p>
              <h2 id="ww-am-modal-title" className="ww-am-modal-title">{activity.name}</h2>
              <p className="ww-am-modal-desc">{activity.description}</p>
            </div>
          </div>
          <div className="ww-am-modal-head-r">
            {status && (
              <span className={'ww-am-pill ww-tone-' + t}>
                <i className="ww-am-dot" />{status}
              </span>
            )}
            <button
              type="button"
              className="ww-am-modal-close"
              onClick={onClose}
              aria-label="Close details"
              data-autofocus
            >
              <X size={18} strokeWidth={1.4} />
            </button>
          </div>
        </header>

        <div className="ww-am-modal-body">
          {!result ? (
            <p className="ww-am-foot">No recommendation data is available for this activity yet.</p>
          ) : (
            <>
              <section className="ww-am-modal-section">
                <div className="ww-am-modal-answer">
                  <p className="ww-am-eyebrow">
                    {activityId === 'commute' ? 'Recommended departure'
                      : period === 'today' ? 'Best time today'
                      : period === 'tomorrow' ? 'Best time tomorrow'
                      : 'Best time · next 7 days'}
                  </p>
                  <p className="ww-am-modal-time">{bestTimeLabel(period, best)}</p>
                  <p className="ww-am-modal-reason">
                    {best?.reasons?.[0] || result.reasons?.[0] || 'Weather explanation unavailable.'}
                  </p>
                  {best?.duration_range_hours && (
                    <p className="ww-am-modal-meta">
                      Estimated duration · {best.duration_range_hours.min}–{best.duration_range_hours.max} hours
                    </p>
                  )}
                  <Timeline windows={result.windows} />
                </div>
              </section>

              {result.reasons.length > 0 && (
                <section className="ww-am-modal-section">
                  <h3 className="ww-am-modal-section-t">Why this works</h3>
                  <ul className="ww-am-reasons">
                    {result.reasons.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </section>
              )}

              {activityId === 'laundry' && result.laundry_estimate && (
                <section className="ww-am-modal-section">
                  <h3 className="ww-am-modal-section-t">Laundry &amp; drying</h3>
                  <div className="ww-am-fabricgrid">
                    {(result.laundry_estimate.fabric_estimates || []).map(item => (
                      <div key={item.fabric} className="ww-am-fabric">
                        <span>{item.fabric === 'mixed' ? 'Mixed' : item.fabric}</span>
                        <b>{item.duration_range_hours.min}–{item.duration_range_hours.max} h</b>
                      </div>
                    ))}
                  </div>
                  <div className="ww-am-factrow">
                    <div><span>Best drying</span><b>{result.laundry_estimate.best_drying_window || 'Unavailable'}</b></div>
                    <div><span>Start washing</span><b>{result.laundry_estimate.start_washing_at || 'Unavailable'}</b></div>
                    <div><span>Rain risk</span><b>{result.laundry_estimate.rain_risk_percent == null ? 'Unavailable' : `${result.laundry_estimate.rain_risk_percent}%`}</b></div>
                  </div>
                  <div className="ww-am-chips">
                    {(['outdoors', 'indoors'] as const).map(loc => {
                      const a = result.laundry_estimate?.location_suitability?.[loc]
                      return (
                        <span key={loc} title={a?.reason} className={'ww-am-chip2 ww-tone-' + tone(a?.status)}>
                          <i className="ww-am-dot" />
                          {loc === 'outdoors' ? 'Outdoor' : 'Indoor'} · {a?.status || 'Data unavailable'}
                        </span>
                      )
                    })}
                  </div>
                  <p className="ww-am-foot">{result.laundry_estimate.assumption}</p>
                </section>
              )}

              {activityId === 'commute' && result.traffic_flow && (
                <section className="ww-am-modal-section">
                  <h3 className="ww-am-modal-section-t">Nearby traffic right now</h3>
                  {result.traffic_flow.data_source === 'tomtom' ? (
                    <div className="ww-am-factrow">
                      <div><span>Current speed</span><b>{result.traffic_flow.current_speed_kmph} km/h</b></div>
                      <div><span>Free flow</span><b>{result.traffic_flow.free_flow_speed_kmph} km/h</b></div>
                      <div><span>Congestion</span><b>{result.traffic_flow.traffic_risk_level}</b></div>
                    </div>
                  ) : (
                    <p className="ww-am-foot">{result.traffic_flow.reasons?.[0] || 'Live traffic data unavailable.'}</p>
                  )}
                  {best?.journey_forecast && (
                    <div className="ww-am-factrow" style={{ marginTop: 12 }}>
                      <div><span>Max rain chance</span><b>{best.journey_forecast.max_rain_probability ?? '—'}%</b></div>
                      <div><span>Min visibility</span><b>{best.journey_forecast.min_visibility_km ?? '—'} km</b></div>
                      <div><span>Max wind</span><b>{best.journey_forecast.max_wind_kph ?? '—'} km/h</b></div>
                    </div>
                  )}
                  <p className="ww-am-foot">Current flow near the location, not route-specific traffic or an ETA. Not used to predict traffic at a future departure time.</p>
                </section>
              )}

              {activityId === 'exercise' && result.activity_context && (
                <section className="ww-am-modal-section">
                  <h3 className="ww-am-modal-section-t">Session</h3>
                  <div className="ww-am-factrow">
                    <div><span>Type</span><b style={{ textTransform: 'capitalize' }}>{result.activity_context.type.replace(/_/g, ' ')}</b></div>
                    <div><span>Duration</span><b>{result.activity_context.user_planned_duration_minutes} min</b></div>
                    <div><span>Intensity</span><b style={{ textTransform: 'capitalize' }}>{result.activity_context.intensity}</b></div>
                  </div>
                </section>
              )}

              {activityId === 'morning' && (
                <section className="ww-am-modal-section">
                  <h3 className="ww-am-modal-section-t">Daylight</h3>
                  <div className="ww-am-factrow">
                    <div><span>Sunrise</span><b>{c.sunrise || 'Unavailable'}</b></div>
                    <div><span>Sunset</span><b>{c.sunset || 'Unavailable'}</b></div>
                  </div>
                </section>
              )}

              <section className="ww-am-modal-section">
                <h3 className="ww-am-modal-section-t">Current forecast factors</h3>
                <div className="ww-am-factgrid">
                  {facts.map(([label, value]) => (
                    <div key={label} className="ww-am-fact">
                      <span>{label}</span>
                      <b>{value}</b>
                    </div>
                  ))}
                </div>
              </section>

              {result.windows.length > 1 && (
                <section className="ww-am-modal-section">
                  <h3 className="ww-am-modal-section-t">Other forecast windows</h3>
                  <ul className="ww-am-windows">
                    {result.windows.slice(1).map((w, i) => (
                      <li key={i}>
                        <span className="ww-am-windows-time">{bestTimeLabel(period, w)}</span>
                        <span className={'ww-am-windows-status ww-tone-' + tone(w.status)}>
                          <i className="ww-am-dot" />{w.status}
                        </span>
                        <span className="ww-am-windows-reason">{w.reasons?.[0]}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {result.alternatives.length > 0 && (
                <section className="ww-am-modal-section">
                  <h3 className="ww-am-modal-section-t">Alternatives</h3>
                  <ul className="ww-am-windows">
                    {result.alternatives.slice(0, 4).map((w, i) => (
                      <li key={i}>
                        <span className="ww-am-windows-time">{w.time_window}</span>
                        <span className={'ww-am-windows-status ww-tone-' + tone(w.status)}>
                          <i className="ww-am-dot" />{w.status}
                        </span>
                        <span className="ww-am-windows-reason">{w.reasons?.[0]}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="ww-am-modal-section">
                <h3 className="ww-am-modal-section-t">Settings</h3>
                <div className="ww-am-settings-fields">
                  {settingsBody}
                  <label className="ww-am-check">
                    <input type="checkbox" checked={healthMode} onChange={e => setHealthMode(e.target.checked)} />
                    <span>Cold Wave Health Protection</span>
                  </label>
                </div>
              </section>

              {result.limitations.length > 0 && (
                <section className="ww-am-modal-section">
                  <h3 className="ww-am-modal-section-t">Limitations</h3>
                  <ul className="ww-am-limitations">
                    {result.limitations.map((l, i) => <li key={i}>{l}</li>)}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </div>
  )
}

/* ─────────────────────────────────────────────────────────────────────────
   Main component
   ───────────────────────────────────────────────────────────────────────── */
export default function ActivitiesModule({
  weather, healthMode, setHealthMode, onActivityChange,
}: Props) {
  const [activities, setActivities] = useState<ActivityDefinition[]>([])
  const [activityId, setActivityId] = useState('laundry')
  const [period, setPeriod] = useState<'today' | 'tomorrow' | 'next_7_days'>('today')
  const [timePreference, setTimePreference] = useState<'morning' | 'afternoon' | 'evening' | 'any'>('any')
  const [preferences, setPreferences] = useState(initialPreferences)
  const [result, setResult] = useState<ActivityResult | null>(null)
  const [overview, setOverview] = useState<Record<string, ActivityResult>>({})
  const [loadingOverview, setLoadingOverview] = useState(false)
  const [overviewError, setOverviewError] = useState('')
  const [loadingCatalog, setLoadingCatalog] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [catalogError, setCatalogError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [modalOpen, setModalOpen] = useState(false)
  const lastRequestedId = useRef(activityId)

  useEffect(() => {
    let active = true
    fetch('/api/activities')
      .then(r => r.ok ? r.json() : Promise.reject(new Error('Activities are unavailable.')))
      .then(data => { if (active) { setActivities(data.activities); setCatalogError('') } })
      .catch(() => active && setCatalogError('Activities could not be loaded. Check that the backend is running.'))
      .finally(() => active && setLoadingCatalog(false))
    return () => { active = false }
  }, [])

  useEffect(() => { onActivityChange(activityId) }, [activityId, onActivityChange])

  useEffect(() => {
    if (weather.latitude == null || weather.longitude == null) return
    const timer = window.setInterval(() => setRefreshKey(v => v + 1), 10 * 60 * 1000 + 1000)
    return () => window.clearInterval(timer)
  }, [weather.latitude, weather.longitude])

  useEffect(() => {
    if (weather.latitude == null || weather.longitude == null) {
      setOverview({})
      setResult(null)
      return
    }
    const controller = new AbortController()
    setLoadingOverview(true)
    setLoading(true)
    setError('')
    setOverviewError('')
    lastRequestedId.current = activityId

    fetch('/api/activities/overview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        latitude: weather.latitude,
        longitude: weather.longitude,
        period,
        time_preference: timePreference,
        activity_id: activityId,
        preferences,
      }),
    })
      .then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(new Error(d.detail || 'Live weather unavailable.'))))
      .then(data => {
        if (lastRequestedId.current !== activityId) return
        setOverview(Object.fromEntries(data.activities.map((item: ActivityResult) => [item.activity.id, item])))
        setResult(data.selected)
      })
      .catch(err => {
        if (err.name !== 'AbortError') {
          setOverview({})
          setResult(null)
          setOverviewError(err.message || 'Live weather unavailable.')
          setError(err.message || 'Live weather unavailable. Try again.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingOverview(false)
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [activityId, period, timePreference, preferences, weather.latitude, weather.longitude, refreshKey])

  const updatePreference = (key: string, value: any) =>
    setPreferences(current => ({ ...current, [key]: value }))

  /* Guard: clicking the already-active activity is a no-op. */
  const updateActivity = (id: string) => {
    if (id === activityId) return
    setActivityId(id)
    setError('')
  }

  const selected = activities.find(a => a.id === activityId)
  const selectedWindow = result?.windows?.[0]
  const liveWeather = result ? result.current_conditions : null
  const displayedTemperature = liveWeather ? liveWeather.temperature : weather.temp
  const displayedFeelsLike = liveWeather ? liveWeather.feels_like : weather.feels
  const displayedHumidity = liveWeather ? liveWeather.humidity : weather.humidity
  const displayedWind = liveWeather ? liveWeather.wind_kph : weather.wind
  const displayedAqi = liveWeather ? liveWeather.european_aqi : weather.aqi
  const currentDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())
  const ActiveIcon = iconByActivity[activityId] || Sparkles
  const hasLocation = weather.latitude != null && weather.longitude != null

  return (
    <div className="ww-am">
      {/* Live strip */}
      <section className="ww-am-livebar">
        <div className="ww-am-place">
          <p className="ww-am-eyebrow">{currentDate}</p>
          <h3 className="ww-am-place-city">{weather.city}</h3>
          <p className="ww-am-place-cond">
            {displayedTemperature ?? 'Data unavailable'}°C · feels like {displayedFeelsLike ?? '—'}° · {liveWeather ? liveWeather.condition ?? '—' : weather.condition}
          </p>
        </div>
        <div className="ww-am-stats">
          <Stat label="Humidity" value={`${displayedHumidity ?? '—'}%`} />
          <Stat label="Wind" value={`${displayedWind ?? '—'} km/h`} />
          <Stat label="Rain" value={`${liveWeather ? liveWeather.precipitation_probability ?? '—' : weather.precip ?? '—'}%`} />
          <Stat label="Air quality" value={displayedAqi ?? '—'} />
        </div>
        <div className="ww-am-src">
          <span className="ww-am-live-tag">
            {result?.source?.weather ? 'Live' : 'Offline'} · {result?.source?.weather || 'Waiting for live provider'}
          </span>
          <span>
            Latest observation {result?.forecast_updated_at
              ? new Date(result.forecast_updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'unavailable'} · refreshes every 10 min
          </span>
        </div>
      </section>

      {catalogError && <p role="alert" className="ww-am-notice">{catalogError}</p>}

      {/* Filters */}
      <section className="ww-am-filters-row">
        <Segmented
          ariaLabel="Forecast period"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'today', label: 'Today' },
            { value: 'tomorrow', label: 'Tomorrow' },
            { value: 'next_7_days', label: '7 days' },
          ]}
        />
        <Segmented
          ariaLabel="Preferred time"
          value={timePreference}
          onChange={setTimePreference}
          options={[
            { value: 'any', label: 'Any time' },
            { value: 'morning', label: 'Morning' },
            { value: 'afternoon', label: 'Afternoon' },
            { value: 'evening', label: 'Evening' },
          ]}
        />
      </section>

      {overviewError && <p role="status" className="ww-am-notice">{overviewError}</p>}

      {/* ── All activities grid — FIRST, always visible ────────── */}
      <section className="ww-am-gridsection">
        <div className="ww-am-gridhead">
          <h3 className="ww-am-eyebrow">All activities</h3>
          <p className="ww-am-gridhint">Pick one to see its full answer below</p>
        </div>
        {(loadingCatalog || loadingOverview) && activities.length === 0 ? (
          <div className="ww-am-cardgrid">
            {Array.from({ length: 8 }, (_, i) => <div key={i} className="ww-am-card ww-skel" />)}
          </div>
        ) : (
          <div className="ww-am-cardgrid">
            {activities.map(activity => (
              <ActivityCard
                key={activity.id}
                activity={activity}
                result={overview[activity.id]}
                active={activity.id === activityId}
                loading={loadingOverview}
                period={period}
                onSelect={() => updateActivity(activity.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* ── Mini view — the glance answer for the selected activity ── */}
      {selected && (
        <section className="ww-am-hero">
          <div className="ww-am-hero-top">
            <span className="ww-am-hero-ic"><ActiveIcon size={22} strokeWidth={1.2} /></span>
            <div className="ww-am-hero-id">
              <p className="ww-am-eyebrow">
                {loading && !result ? 'Calculating…'
                  : selectedWindow?.status || result?.status
                    ? headline(selectedWindow?.status || result?.status)
                    : 'Weather-based recommendation'}
              </p>
              <h2 className="ww-am-hero-name">{selected.name}</h2>
            </div>
            {result && (selectedWindow?.status || result.status) && (
              <span className={'ww-am-pill ww-tone-' + tone(selectedWindow?.status || result.status)}>
                <i className="ww-am-dot" />{selectedWindow?.status || result.status}
              </span>
            )}
          </div>

          {!hasLocation && (
            <p className="ww-am-hero-empty">Choose a location to calculate a recommendation.</p>
          )}

          {hasLocation && loading && !result && (
            <div className="ww-am-hero-loading">
              <div className="ww-skel" style={{ height: 34, width: '38%' }} />
              <div className="ww-skel" style={{ height: 18, width: '64%', marginTop: 14 }} />
              <div className="ww-skel" style={{ height: 64, marginTop: 20 }} />
            </div>
          )}

          {error && <p role="alert" className="ww-am-notice">{error}</p>}

          {hasLocation && !loading && result && (
            <>
              <p className="ww-am-hero-time">{bestTimeLabel(period, selectedWindow)}</p>
              <p className="ww-am-hero-reason">
                {selectedWindow?.reasons?.[0] || result.reasons?.[0] || 'Weather explanation unavailable.'}
              </p>
              <Timeline windows={result.windows} />

              {result.windows.length > 1 && (
                <div className="ww-am-hero-windows">
                  <p className="ww-am-eyebrow">Other good windows</p>
                  <ul>
                    {result.windows.slice(1, 4).map((w, i) => (
                      <li key={i}>
                        <span>{bestTimeLabel(period, w)}</span>
                        <em>{w.reasons?.[0]}</em>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                className="ww-am-details-btn"
                onClick={() => setModalOpen(true)}
              >
                View full details
              </button>
            </>
          )}
        </section>
      )}

      {/* ── Full-detail modal — floats centered ───────────────── */}
      {modalOpen && selected && (
        <DetailModal
          activity={selected}
          result={result}
          activityId={activityId}
          period={period}
          preferences={preferences}
          healthMode={healthMode}
          setHealthMode={setHealthMode}
          updatePreference={updatePreference}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
    
  )
}
