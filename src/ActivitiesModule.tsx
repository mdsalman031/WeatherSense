import { useEffect, useState } from 'react'
import {
  Activity, Bike, BriefcaseBusiness, CloudSun, Home, Shirt, Sparkles,
  Sun, Wind,
} from 'lucide-react'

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

function statusStyle(status?: string) {
  if (status === 'Good') return 'bg-gradient-to-br from-[#EAF7F0] to-[#F7FCF9] text-[#207451] ring-1 ring-[#B9E6D0]'
  if (status === 'Moderate') return 'bg-gradient-to-br from-[#FFF6E7] to-[#FFFDF7] text-[#A76611] ring-1 ring-[#F0DCB4]'
  if (status === 'Poor') return 'bg-gradient-to-br from-[#FFF0F0] to-[#FFFAFA] text-[#C75252] ring-1 ring-[#F3C9C9]'
  return 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
}

function Label({ children }: { children: string }) {
  return <label className="block text-xs font-bold text-slate-600">{children}</label>
}

function TimeWindowTimeline({ windows }: { windows: ActivityWindow[] }) {
  if (!windows.length) return <p className="mt-4 text-sm text-slate-500">No suitable forecast windows are available.</p>
  const byHour = new Map<number, ActivityWindow>()
  windows.forEach(window => {
    const hour = Number(window.time?.slice(11, 13))
    if (Number.isInteger(hour) && hour >= 0 && hour < 24 && !byHour.has(hour)) byHour.set(hour, window)
  })

  return <div className="mt-4" aria-label="Recommended times across the day">
    <div className="grid gap-[2px]" style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}>
      {Array.from({ length: 24 }, (_, hour) => {
        const window = byHour.get(hour)
        return <span key={hour} title={window ? `${window.time_window}: ${window.status}` : `${hour.toString().padStart(2, '0')}:00`}
          className={'h-7 rounded-md transition '+(window ? statusStyle(window.status)+' shadow-[0_2px_6px_-4px_rgba(15,23,42,0.25)]' : 'bg-slate-100/80')}/>
      })}
    </div>
    <div className="mt-1 flex justify-between text-[10px] text-slate-400"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span></div>
    <p className="mt-2 text-[10px] text-slate-500">Highlighted hours mark the highest-ranked forecast windows in the selected period.</p>
  </div>
}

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

  useEffect(() => {
    let active = true
    fetch('/api/activities')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Activities are unavailable.')))
      .then(data => {
        if (!active) return
        setActivities(data.activities)
        setCatalogError('')
      })
      .catch(() => active && setCatalogError('Activities could not be loaded. Check that the backend is running.'))
      .finally(() => active && setLoadingCatalog(false))
    return () => { active = false }
  }, [])

  useEffect(() => {
    onActivityChange(activityId)
  }, [activityId, onActivityChange])

  useEffect(() => {
    if (weather.latitude == null || weather.longitude == null) return
    const timer = window.setInterval(() => setRefreshKey(value => value + 1), 10 * 60 * 1000 + 1000)
    return () => window.clearInterval(timer)
  }, [weather.latitude, weather.longitude])

  useEffect(() => {
    if (weather.latitude == null || weather.longitude == null) {
      setOverview({})
      setResult(null)
      return
    }
    const controller = new AbortController()
    setOverview({})
    setResult(null)
    setLoadingOverview(true)
    setLoading(true)
    setError('')
    setOverviewError('')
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
      .then(response => response.ok ? response.json() : response.json().then(data => Promise.reject(new Error(data.detail || 'Live weather unavailable.'))))
      .then(data => {
        setOverview(Object.fromEntries(data.activities.map((item: ActivityResult) => [item.activity.id, item])))
        setResult(data.selected)
      })
      .catch(error => {
        if (error.name !== 'AbortError') {
          setOverview({})
          setResult(null)
          setOverviewError(error.message || 'Live weather unavailable.')
          setError(error.message || 'Live weather unavailable. Try again.')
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

  const updatePreference = (key: string, value: any) => setPreferences(current => ({ ...current, [key]: value }))
  const selected = activities.find(item => item.id === activityId)
  const selectedWindow = result?.windows?.[0]
  const liveWeather = result ? result.current_conditions : null
  const displayedTemperature = liveWeather ? liveWeather.temperature : weather.temp
  const displayedFeelsLike = liveWeather ? liveWeather.feels_like : weather.feels
  const displayedHumidity = liveWeather ? liveWeather.humidity : weather.humidity
  const displayedWind = liveWeather ? liveWeather.wind_kph : weather.wind
  const displayedAqi = liveWeather ? liveWeather.european_aqi : weather.aqi
  const currentDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())
  const updateActivity = (id: string) => {
    setActivityId(id)
    onActivityChange(id)
    setResult(null)
  }

  const renderOptions = () => {
    if (activityId === 'laundry') return <div className="space-y-4">
      <div><Label>Fabric or clothing type</Label><select value={preferences.fabric} onChange={event => updatePreference('fabric', event.target.value)} className="activity-input"><option value="cotton">Cotton</option><option value="synthetic">Synthetic</option><option value="wool">Wool</option><option value="denim">Denim</option><option value="linen">Linen</option><option value="mixed">Mixed fabrics</option><option value="custom">Custom load</option></select></div>
      <div><Label>Approximate load size (kg)</Label><input type="number" min="0.5" max="15" step="0.5" value={preferences.load_kg} onChange={event => updatePreference('load_kg', Number(event.target.value))} className="activity-input"/></div>
      <div><Label>Drying location</Label><select value={preferences.indoor ? 'indoor' : 'outdoor'} onChange={event => updatePreference('indoor', event.target.value === 'indoor')} className="activity-input"><option value="outdoor">Outdoors</option><option value="indoor">Indoors</option></select></div>
      {!preferences.indoor && <div><Label>Direct sunlight</Label><select value={preferences.direct_sun === null ? 'unknown' : String(preferences.direct_sun)} onChange={event => updatePreference('direct_sun', event.target.value === 'unknown' ? null : event.target.value === 'true')} className="activity-input"><option value="unknown">Not sure</option><option value="true">Available</option><option value="false">Unavailable</option></select></div>}
      {preferences.indoor && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={preferences.fan_available} onChange={event => updatePreference('fan_available', event.target.checked)} className="accent-[#2775CC]"/>Fan or indoor drying assistance available</label>}
    </div>

    if (activityId === 'commute') return <div className="space-y-4">
      <div><Label>Travel mode</Label><select value={preferences.transport_mode} onChange={event => updatePreference('transport_mode', event.target.value)} className="activity-input"><option value="walking">Walking</option><option value="bicycle">Bicycle</option><option value="two_wheeler">Two-wheeler</option><option value="car">Car</option><option value="public_transport">Public transport</option></select></div>
      <p className="rounded-2xl bg-gradient-to-br from-[#FFF6E7] to-[#FFFDF7] p-3.5 text-xs leading-5 text-[#765018] ring-1 ring-[#F0DCB4]/70">Recommendations are weather-based. Nearby live traffic is shown when available; without a route, it cannot provide a route-specific ETA.</p>
    </div>

    if (activityId === 'exercise') return <div className="space-y-4">
      <div><Label>Activity type</Label><select value={preferences.exercise_type} onChange={event => updatePreference('exercise_type', event.target.value)} className="activity-input"><option value="walking">Walking</option><option value="running">Running</option><option value="cycling">Cycling</option><option value="outdoor_workout">Outdoor gym/workout</option><option value="yoga">Yoga or meditation</option><option value="recreation">Outdoor recreation</option></select></div>
      <div className="grid grid-cols-2 gap-3"><div><Label>Duration (minutes)</Label><input type="number" min="5" max="240" value={preferences.duration_minutes} onChange={event => updatePreference('duration_minutes', Number(event.target.value))} className="activity-input"/></div><div><Label>Intensity</Label><select value={preferences.intensity} onChange={event => updatePreference('intensity', event.target.value)} className="activity-input"><option value="low">Low</option><option value="moderate">Moderate</option><option value="high">High</option></select></div></div>
    </div>

    if (activityId === 'morning') return <p className="text-sm leading-6 text-slate-600">Morning windows use the local daylight period and actual hourly forecast. Bedroom temperature and sleep quality are not measured.</p>

    if (activityId === 'condensation') return <div className="grid grid-cols-2 gap-3">
      <div><Label>Indoor temperature (°C)</Label><input type="number" value={preferences.indoor_temperature ?? ''} onChange={event => updatePreference('indoor_temperature', event.target.value === '' ? null : Number(event.target.value))} placeholder="Optional" className="activity-input"/></div>
      <div><Label>Indoor humidity (%)</Label><input type="number" min="0" max="100" value={preferences.indoor_humidity ?? ''} onChange={event => updatePreference('indoor_humidity', event.target.value === '' ? null : Number(event.target.value))} placeholder="Optional" className="activity-input"/></div>
      <p className="col-span-2 text-xs leading-5 text-slate-500">Without indoor readings, the module will not estimate condensation risk.</p>
    </div>

    if (activityId === 'health') return <p className="text-sm leading-6 text-slate-600">Shows general weather, UV, and air-quality precautions for the selected location. No household profile or medical details are collected.</p>

    if (activityId === 'home-care') return <div className="space-y-3">
      <p className="text-sm leading-6 text-slate-600">Recommendations account for rain, wind, outdoor air quality, and dew point where available.</p>
      <p className="rounded-2xl bg-gradient-to-br from-[#FFF6E7] to-[#FFFDF7] p-3.5 text-xs leading-5 text-[#765018] ring-1 ring-[#F0DCB4]/70">Outdoor humidity alone cannot tell whether opening windows will lower indoor humidity.</p>
    </div>

    return <p className="text-sm leading-6 text-slate-600">Recommendations use hourly rain, wind, temperature, and air-quality forecasts. No custom schedule is needed.</p>
  }

  return <div className="activities-module space-y-6">
    {/* Header — soft glass */}
    <header className="relative overflow-hidden rounded-3xl border border-[#DCEAF8] bg-gradient-to-br from-[#F6FAFF] via-white to-[#F3F9FF] p-5 shadow-[0_1px_0_rgba(255,255,255,0.8)_inset,0_12px_32px_-20px_rgba(39,117,204,0.25)] md:p-6">
      <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#DCEEFF]/60 blur-3xl"/>
      <div className="relative flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-bold tracking-[.14em] text-[#3D8BDB]">ACTIVITY INTELLIGENCE · {currentDate.toUpperCase()}</p>
          <h2 className="serif mt-2 text-3xl font-bold tracking-tight md:text-4xl">Activities</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">Find the best time for everyday activities based on your local conditions.</p>
        </div>
        <div className="rounded-2xl border border-white/70 bg-white/70 px-4 py-3 text-sm shadow-[0_8px_24px_-16px_rgba(15,23,42,0.25)] ring-1 ring-slate-200/60 backdrop-blur">
          <b className="block tracking-tight">{weather.city}</b>
          <span className="text-slate-500">{displayedTemperature ?? 'Data unavailable'}°C · feels like {displayedFeelsLike ?? 'Data unavailable'}° · {liveWeather ? liveWeather.condition ?? 'Data unavailable' : weather.condition}</span>
        </div>
      </div>
    </header>

    {/* Live status strip — translucent pill bar */}
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/70 bg-white/70 p-4 shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_8px_24px_-20px_rgba(15,23,42,0.25)] backdrop-blur">
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
        <span>Humidity <b className="text-ink">{displayedHumidity ?? 'Data unavailable'}%</b></span>
        <span>Wind <b className="text-ink">{displayedWind ?? 'Data unavailable'} km/h</b></span>
        <span>Rain chance <b className="text-ink">{liveWeather ? liveWeather.precipitation_probability ?? 'Data unavailable' : weather.precip ?? 'Data unavailable'}%</b></span>
        <span>Air quality <b className="text-ink">{displayedAqi ?? 'Data unavailable'}</b></span>
      </div>
      <div className="text-right text-xs text-slate-400">
        <p><span className={'mr-2 inline-flex items-center gap-1.5 font-bold '+(result?.source?.weather ? 'text-[#207451]' : 'text-slate-500')}>
          <i className={'h-1.5 w-1.5 rounded-full '+(result?.source?.weather ? 'bg-[#2D9B6F] shadow-[0_0_0_3px_rgba(45,155,111,0.18)] animate-pulse' : 'bg-slate-400')}/>
          {result?.source?.weather ? 'LIVE' : 'LIVE DATA UNAVAILABLE'}
        </span>{result?.source?.weather || 'Waiting for live provider'}</p>
        <p className="mt-1">Latest observation {result?.forecast_updated_at ? new Date(result.forecast_updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'unavailable'} · auto-refresh every 10 min</p>
      </div>
    </section>

    {/* Period + time preference */}
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div><Label>Forecast period</Label><select value={period} onChange={event => setPeriod(event.target.value as typeof period)} className="activity-input"><option value="today">Today</option><option value="tomorrow">Tomorrow</option><option value="next_7_days">Next 7 days</option></select></div>
      <div><Label>Preferred time</Label><select value={timePreference} onChange={event => setTimePreference(event.target.value as typeof timePreference)} className="activity-input"><option value="any">Any time</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option></select></div>
    </section>

    {/* Activity picker */}
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="section-title">Choose an activity</h3>
        <span className="text-xs text-slate-400">Select a card to see its recommendation</span>
      </div>
      {(loadingCatalog || loadingOverview) && activities.length === 0 && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-36 animate-pulse rounded-3xl bg-gradient-to-br from-slate-100 to-slate-50"/>)}
      </div>}
      {catalogError && <p role="alert" className="rounded-2xl bg-[#FFF0F0] p-4 text-sm text-[#A64343] ring-1 ring-[#F3C9C9]">{catalogError}</p>}
      {!loadingCatalog && !catalogError && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {activities.map(activity => {
          const Icon = iconByActivity[activity.id] || Sparkles
          const activityResult = overview[activity.id]
          const bestWindow = activityResult?.windows?.[0]
          const currentStatus = bestWindow?.status || (activity.id === activityId ? result?.status : activityResult?.status) || (loadingOverview ? 'Updating…' : 'Data unavailable')
          const laundryRange = activityResult?.laundry_estimate?.duration_range_hours
          const timeLabel = activity.id === 'commute' ? 'Recommended departure' : period === 'today' ? 'Best time today' : period === 'tomorrow' ? 'Best time tomorrow' : 'Best time · next 7 days'
          const bestTime = bestWindow?.time_window && period === 'next_7_days' && bestWindow.time ? `${bestWindow.time.slice(5, 10)} · ${bestWindow.time_window}` : bestWindow?.time_window
          const isActive = activity.id === activityId
          return <article key={activity.id}
            className={'group relative overflow-hidden rounded-3xl border bg-white p-4 transition duration-200 '+(isActive
              ?'border-[#9CC6EE] bg-gradient-to-br from-[#F7FBFF] to-white shadow-[0_16px_36px_-24px_rgba(39,117,204,0.45)]'
              :'border-slate-200 hover:border-slate-300 hover:shadow-[0_16px_36px_-28px_rgba(15,23,42,0.3)]')}>
            {isActive && <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[#DCEEFF]/60 blur-2xl"/>}
            <div className="relative flex items-start justify-between gap-2">
              <span className={'grid h-9 w-9 place-items-center rounded-xl transition '+(isActive?'bg-[#DCEEFF] text-[#2775CC] ring-1 ring-[#B9D8F5]':'bg-[#EAF3FF] text-[#2775CC]')}><Icon size={18}/></span>
              <span className={'rounded-full px-2 py-1 text-[10px] font-bold '+statusStyle(currentStatus)}>{currentStatus}</span>
            </div>
            <h4 className="relative mt-3 text-sm font-bold tracking-tight">{activity.name}</h4>
            <p className="relative mt-3 text-[10px] font-bold uppercase tracking-wide text-slate-400">{timeLabel}</p>
            <p className="relative mt-1 text-lg font-bold tracking-tight text-ink">{bestTime || (loadingOverview ? 'Updating…' : 'Unavailable')}</p>
            {laundryRange && <p className="relative mt-1 text-xs font-semibold text-[#2775CC]">Drying estimate {laundryRange.min}–{laundryRange.max} h</p>}
            {activityResult?.activity_context && <p className="relative mt-1 text-xs font-semibold text-[#2775CC]">Suggested session {activityResult.activity_context.user_planned_duration_minutes} min</p>}
            <p className="relative mt-2 min-h-10 text-xs leading-5 text-slate-500">{bestWindow?.reasons?.[0] || activityResult?.reasons?.[0] || activity.description}</p>
            <button type="button" onClick={() => updateActivity(activity.id)} aria-pressed={isActive} className="relative mt-3 text-xs font-bold text-[#2775CC] transition group-hover:translate-x-0.5">View details →</button>
          </article>
        })}
      </div>}
      {overviewError && <p role="status" className="mt-3 text-xs text-[#A64343]">{overviewError}</p>}
    </section>

    {/* Recommendation panel */}
    {selected && <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_20px_50px_-30px_rgba(15,23,42,0.25)] md:p-6">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b from-[#F3F9FF] to-transparent opacity-70"/>
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-[.14em] text-[#3D8BDB]">WEATHER-BASED RECOMMENDATION</p>
          <h3 className="mt-1 text-xl font-bold tracking-tight">{selected.name}</h3>
        </div>
        {result && <div className="flex items-center gap-2">
          <span className={'rounded-full px-3 py-1.5 text-xs font-bold '+statusStyle(selectedWindow?.status || result.status)}>{selectedWindow?.status || result.status}</span>
          <span className="text-xs text-slate-500">{result.confidence} confidence</span>
        </div>}
      </div>

      {loading && <div className="relative mt-5 space-y-3" aria-label="Loading recommendation">
        <div className="h-5 w-2/3 animate-pulse rounded bg-slate-100"/>
        <div className="h-16 animate-pulse rounded-2xl bg-slate-100"/>
      </div>}
      {error && <div role="alert" className="relative mt-4 rounded-2xl bg-[#FFF0F0] p-4 text-sm text-[#A64343] ring-1 ring-[#F3C9C9]">{error}</div>}

      {!loading && result && <>
        {/* Best window — soft radial glow */}
        <div className="relative mt-5 overflow-hidden rounded-3xl border border-[#DCEAF8] bg-gradient-to-br from-[#F6FAFF] via-white to-[#F3F9FF] p-5">
          <div className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-[#DCEEFF]/60 blur-3xl"/>
          <div className="relative">
            <p className="text-xs font-bold uppercase tracking-wide text-[#2775CC]">{activityId === 'commute' ? 'Recommended departure' : period === 'today' ? 'Best time today' : period === 'tomorrow' ? 'Best time tomorrow' : 'Best time · next 7 days'}</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-ink">{selectedWindow?.time_window ? `${period === 'next_7_days' && selectedWindow.time ? `${selectedWindow.time.slice(5, 10)} · ` : ''}${selectedWindow.time_window}` : 'No suitable forecast window'}</p>
            <p className="mt-2 text-sm leading-6 text-slate-600">{selectedWindow?.reasons?.[0] || result.reasons?.[0] || 'Weather explanation unavailable.'}</p>
            {selectedWindow?.duration_range_hours && <p className="mt-2 text-sm font-semibold text-[#2775CC]">Estimated duration: {selectedWindow.duration_range_hours.min}–{selectedWindow.duration_range_hours.max} hours</p>}
            <TimeWindowTimeline windows={result.windows}/>
          </div>
        </div>

        {/* Laundry estimates */}
        {activityId === 'laundry' && result.laundry_estimate && <div className="relative mt-5 rounded-3xl border border-slate-200/80 bg-gradient-to-br from-white to-slate-50/60 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold">Laundry & drying estimates</h4>
              <p className="mt-1 text-xs leading-5 text-slate-500">Calculated for this forecast, selected load size, and drying setup. Ranges are estimates, not guarantees.</p>
            </div>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold capitalize text-slate-600 ring-1 ring-slate-200">{result.laundry_estimate.drying_location || (preferences.indoor ? 'indoors' : 'outdoors')}</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {(result.laundry_estimate.fabric_estimates || []).map(item => <div key={item.fabric} className="rounded-2xl bg-white/80 px-3 py-2 ring-1 ring-slate-200/70">
              <span className="block text-xs capitalize text-slate-500">{item.fabric === 'mixed' ? 'Mixed fabrics' : item.fabric}</span>
              <b className="mt-1 block text-sm tracking-tight">{item.duration_range_hours.min}–{item.duration_range_hours.max} h</b>
            </div>)}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
            <span>Best drying window: <b>{result.laundry_estimate.best_drying_window || 'Unavailable'}</b></span>
            <span>Start washing: <b>{result.laundry_estimate.start_washing_at || 'Unavailable'}</b></span>
            <span>Rain risk: <b>{result.laundry_estimate.rain_risk_percent == null ? 'Unavailable' : `${result.laundry_estimate.rain_risk_percent}%`}</b></span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            {(['outdoors', 'indoors'] as const).map(location => {
              const assessment = result.laundry_estimate?.location_suitability?.[location]
              return <span key={location} title={assessment?.reason} className={'rounded-full px-3 py-1.5 font-semibold '+statusStyle(assessment?.status)}>{location === 'outdoors' ? 'Outdoor' : 'Indoor'} drying · {assessment?.status || 'Data unavailable'}</span>
            })}
          </div>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">Estimates use forecast temperature, humidity, wind and sunlight; airflow and garment spacing can change actual drying time. {result.laundry_estimate.assumption}</p>
        </div>}

        {/* Traffic */}
        {activityId === 'commute' && <div className="relative mt-5 rounded-3xl border border-slate-200/80 bg-gradient-to-br from-white to-slate-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold">Nearby traffic right now</h4>
            {result.traffic_flow && <span className={'rounded-full px-3 py-1 text-xs font-bold '+statusStyle(result.traffic_flow.traffic_risk_level === 'high' ? 'Poor' : result.traffic_flow.traffic_risk_level === 'moderate' ? 'Moderate' : result.traffic_flow.traffic_risk_level === 'low' ? 'Good' : 'Unavailable')}>{result.traffic_flow.traffic_risk_level === 'unavailable' ? 'Unavailable' : `${result.traffic_flow.traffic_risk_level} congestion`}</span>}
          </div>
          {result.traffic_flow?.data_source === 'tomtom'
            ? <p className="mt-2 text-sm text-slate-600">Traffic: {result.traffic_flow.current_speed_kmph} km/h (free flow {result.traffic_flow.free_flow_speed_kmph} km/h)</p>
            : <p className="mt-2 text-sm text-slate-500">{result.traffic_flow?.reasons?.[0] || 'Live traffic data unavailable.'}</p>}
          <p className="mt-1 text-xs leading-5 text-slate-500">Current flow near the selected location, not route-specific traffic or an ETA. It is not used to predict traffic at a future departure time.</p>
        </div>}

        {activityId === 'exercise' && result.activity_context && <p className="relative mt-3 text-xs text-slate-500">Suggested {result.activity_context.type.replace(/_/g, ' ')} session: {result.activity_context.user_planned_duration_minutes} min · {result.activity_context.intensity} intensity.</p>}

        {/* Soft details cards */}
        <div className="relative mt-5 space-y-3">
          <details className="group rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3 transition open:bg-slate-50/60">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold">
              <span>Other forecast windows</span>
              <span className="text-slate-400 transition group-open:rotate-180">⌄</span>
            </summary>
            {result.windows.length ? <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {result.windows.map((window, index) => <article key={`${window.time}-${index}`} className="rounded-2xl bg-gradient-to-br from-white to-slate-50 p-3 ring-1 ring-slate-200/70">
                <div className="flex items-center justify-between gap-2">
                  <b className="text-sm">{window.time_window}</b>
                  <span className={'rounded-full px-2 py-1 text-[10px] font-bold '+statusStyle(window.status)}>{window.status}</span>
                </div>
                <p className="mt-2 text-xs leading-5 text-slate-600">{window.reasons[0]}</p>
                {window.duration_range_hours && <p className="mt-2 text-xs font-semibold text-slate-600">Drying: {window.duration_range_hours.min}–{window.duration_range_hours.max} h · rain risk {window.rain_risk_percent ?? '—'}%</p>}
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-500">
                  <span>{window.weather.temperature ?? '—'}°C feels {window.weather.feels_like ?? '—'}°</span>
                  <span>Rain {window.weather.precipitation_probability ?? '—'}%</span>
                  <span>Wind {window.weather.wind_kph ?? '—'} km/h</span>
                  <span>UV {window.weather.uv_index ?? '—'}</span>
                  <span>AQI {window.weather.european_aqi ?? '—'}</span>
                </div>
              </article>)}
            </div> : <p className="mt-3 text-sm text-slate-500">No suitable forecast windows are available for this selection. Try another period.</p>}
          </details>

          <details className="group rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3 transition open:bg-slate-50/60">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold">
              <span>Weather factors, alternatives & limitations</span>
              <span className="text-slate-400 transition group-open:rotate-180">⌄</span>
            </summary>
            {activityId === 'morning' && <p className="mt-3 text-xs text-slate-600">Sunrise {result.current_conditions.sunrise || 'Data unavailable'} · sunset {result.current_conditions.sunset || 'Data unavailable'}. Bedroom temperature and sleep quality are not measured.</p>}
            {activityId === 'commute' && selectedWindow?.journey_forecast && <p className="mt-3 text-xs text-slate-600">Forecast during a predefined 30-minute travel estimate: rain chance up to {selectedWindow.journey_forecast.max_rain_probability ?? 'Data unavailable'}%, visibility down to {selectedWindow.journey_forecast.min_visibility_km ?? 'Data unavailable'} km. This is not a predicted route ETA.</p>}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-white/80 p-3 ring-1 ring-slate-200/70">
                <b className="text-xs">Current forecast factors</b>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                  <span>Temperature: {result.current_conditions.temperature ?? 'Unavailable'}°C</span>
                  <span>Feels like: {result.current_conditions.feels_like ?? 'Unavailable'}°C</span>
                  <span>Humidity: {result.current_conditions.humidity ?? 'Unavailable'}%</span>
                  <span>Wind: {result.current_conditions.wind_kph ?? 'Unavailable'} km/h</span>
                  <span>Rain: {result.current_conditions.precipitation_probability ?? 'Unavailable'}%</span>
                  <span>Visibility: {result.current_conditions.visibility_km ?? 'Unavailable'} km</span>
                  <span>AQI: {result.current_conditions.european_aqi ?? 'Unavailable'}</span>
                  <span>PM2.5: {result.current_conditions.pm2_5 ?? 'Unavailable'} µg/m³</span>
                  <span>UV: {result.current_conditions.uv_index ?? 'Unavailable'}</span>
                  <span>Dew point: {result.current_conditions.dew_point ?? 'Unavailable'}°C</span>
                  <span>Cloud cover: {result.current_conditions.cloud_cover ?? 'Unavailable'}%</span>
                  <span>Solar: {result.current_conditions.solar_radiation_w_m2 ?? 'Unavailable'} W/m²</span>
                </div>
              </div>
              <div className="rounded-2xl bg-white/80 p-3 ring-1 ring-slate-200/70">
                <b className="text-xs">Current-condition notes</b>
                <ul className="mt-2 space-y-1 text-[11px] leading-5 text-slate-600">
                  {result.reasons.map((item, index) => <li key={`reason-${index}`}>• {item}</li>)}
                </ul>
                <b className="mt-3 block text-xs">Limitations & alternatives</b>
                <ul className="mt-2 space-y-1 text-[11px] leading-5 text-slate-600">
                  {result.limitations.map((item, index) => <li key={`limitation-${index}`}>• {item}</li>)}
                  {result.alternatives.slice(0, 2).map((item, index) => <li key={`alternative-${index}`}>Alternative: {item.time_window} — {item.reasons[0]}</li>)}
                </ul>
              </div>
            </div>
          </details>

          <details className="group rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3 transition open:bg-slate-50/60">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold">
              <span>Activity settings</span>
              <span className="text-slate-400 transition group-open:rotate-180">⌄</span>
            </summary>
            <div className="mt-4 max-w-xl">{renderOptions()}</div>
            <label className="mt-5 flex cursor-pointer items-center justify-between border-t border-slate-100 pt-4 text-sm font-semibold">
              <span>Cold Wave Health Protection</span>
              <input checked={healthMode} onChange={event => setHealthMode(event.target.checked)} type="checkbox" className="h-4 w-4 accent-[#2775CC]"/>
            </label>
            <p className="mt-1 text-xs leading-5 text-slate-500">Adds a separate general precaution check for outdoor exercise; it is not medical advice.</p>
          </details>
        </div>
      </>}
      {!loading && !result && !error && <p className="relative mt-4 text-sm text-slate-500">Choose a location to calculate an explainable forecast-based recommendation.</p>}
    </section>}
  </div>
}