// @ts-nocheck
import { useEffect, useState } from 'react'
import {
  Activity, ArrowRight, Bell, Cloud, CloudRain, CloudSun, CalendarDays, ChevronDown, Droplets,
  Footprints, Home, LocateFixed, Map, Moon, Navigation, Shirt, Snowflake, Sparkles, Sun,
  Sunrise, Sunset, Umbrella, Wind, X,
} from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import ActivitiesModule from './ActivitiesModule'
import BetterImpactMap from './BetterImpactMap'
import './styles.css'

type Tab = 'Overview' | 'Activities' | 'My Planner' | 'What If?' | 'Impact Map'

const nav: { label: Tab; short: string; icon: any; hint: string }[] = [
  { label: 'Overview', short: 'Overview', icon: Home, hint: 'Today at a glance' },
  { label: 'Activities', short: 'Activities', icon: Activity, hint: 'Best times for tasks' },
  { label: 'My Planner', short: 'Planner', icon: CalendarDays, hint: 'Your weather-aware day' },
  { label: 'What If?', short: 'What if', icon: Sparkles, hint: 'Test a scenario' },
  { label: 'Impact Map', short: 'Map', icon: Map, hint: 'Nearby conditions' },
]

let weather: any = {
  city: 'Choose a location', temp: null, feels: null, condition: 'Live weather will appear here',
  humidity: null, wind: null, sunrise: '—', sunset: '—', precip: null, visibility: '—',
  source: 'Waiting for a selected location', aqi: null,
}
let hourly: { t: string; v: number }[] = []
let days: { label: string; min: number; max: number; condition: string }[] = []

const dateLabel = () => new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
const greetingWord = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/* Hairline arc with one point of light — the only brand mark. */
function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".22" strokeWidth="1" />
      <path d="M3.54 15.08 A9 9 0 0 1 18.36 5.64" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="18.36" cy="5.64" r="1.45" fill="currentColor" />
    </svg>
  )
}

function ConditionIcon({ text = '', size = 18 }: { text?: string; size?: number }) {
  const t = (text || '').toLowerCase()
  const I = t.includes('snow') ? Snowflake
    : t.includes('rain') || t.includes('drizzle') || t.includes('shower') ? CloudRain
    : t.includes('cloud') || t.includes('overcast') ? Cloud
    : t.includes('clear') || t.includes('sun') ? Sun
    : CloudSun
  return <I size={size} strokeWidth={1.2} />
}

function PageHead({ eyebrow, title, text, aside }: { eyebrow: string; title: string; text?: string; aside?: any }) {
  return (
    <header className="ww-pagehead">
      <div>
        <p className="ww-eyebrow">{eyebrow}</p>
        <h2 className="ww-title">{title}</h2>
        {text && <p className="ww-lede">{text}</p>}
      </div>
      {aside}
    </header>
  )
}

export default function App() {
  const saved = typeof window !== 'undefined' ? localStorage.getItem('winterwise-live-location-v1') : null
  const [coords, setCoords] = useState(saved ? JSON.parse(saved) : null)
  const [tab, setTab] = useState<Tab>('Overview')
  const [locationOpen, setLocationOpen] = useState(!saved)
  const [dark, setDark] = useState(() => localStorage.getItem('winterwise-theme') === 'dark')
  const [healthMode, setHealthMode] = useState(() => localStorage.getItem('winterwise-health-mode') === 'on')
  const [healthDemo, setHealthDemo] = useState(false)
  const [, refresh] = useState(0)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('winterwise-theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => { localStorage.setItem('winterwise-health-mode', healthMode ? 'on' : 'off') }, [healthMode])

  useEffect(() => {
    if (!coords) return
    fetch(`/api/weather/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(data => {
        const c = data.current
        const observed = data.hourly?.find((x: any) => x.is_observed)
        const upcoming = data.hourly?.find((x: any) => !x.is_observed)
        weather = {
          city: coords.name, latitude: coords.latitude, longitude: coords.longitude,
          temp: c.temperature, feels: c.feels_like, condition: c.condition,
          humidity: c.humidity, wind: c.wind_kph,
          sunrise: c.sunrise?.slice(11, 16) || '—', sunset: c.sunset?.slice(11, 16) || '—',
          precip: upcoming?.precipitation_probability ?? null,
          visibility: `${observed?.visibility_km ?? '—'} km`,
          source: 'Live data · Open-Meteo', aqi: c.air_quality,
        }
        const start = Math.max(0, data.hourly.findIndex((x: any) => x.is_observed))
        hourly = data.hourly.slice(start, start + 24).map((x: any, i: number) => ({ t: i === 0 ? 'Now' : x.time.slice(11, 16), v: x.temperature }))
        days = data.daily.map((x: any, i: number) => ({
          label: i === 0 ? 'Today' : new Date(`${x.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }),
          min: Math.round(x.temperature_min), max: Math.round(x.temperature_max), condition: x.condition,
        }))
        refresh(n => n + 1)
      })
      .catch(() => {
        weather = { ...weather, source: 'Live provider unavailable — retry later' }
        refresh(n => n + 1)
      })
  }, [coords])

  const selectLocation = (place: { latitude: number; longitude: number; name: string }) => {
    localStorage.setItem('winterwise-live-location-v1', JSON.stringify(place))
    setCoords(place)
    setLocationOpen(false)
  }

  const current = nav.find(n => n.label === tab)

  const view =
    tab === 'Overview' ? <Overview dark={dark} setTab={setTab} />
    : tab === 'Activities' ? <BetterActivities healthMode={healthMode} setHealthMode={setHealthMode} demoMode={healthDemo} setDemoMode={setHealthDemo} />
    : tab === 'My Planner' ? <BetterPlanner healthMode={healthMode} demoMode={healthDemo} />
    : tab === 'What If?' ? <Simulator />
    : <ImpactMapPage />

  return (
    <div className={'ww' + (dark ? ' dark' : '')}>
      <div className="ww-aura" aria-hidden="true"><i /><i /><i /></div>
      <div className="ww-grain" aria-hidden="true" />

      {/* Sidebar — desktop */}
      <aside className="ww-side" aria-label="Primary navigation">
        <div className="ww-brand">
          <Mark size={26} />
          <span className="ww-brand-name">WinterWise</span>
        </div>

        <nav className="ww-nav">
          {nav.map(({ label, short, icon: Icon }) => (
            <button key={label} type="button" onClick={() => setTab(label)}
              aria-current={tab === label ? 'page' : undefined}
              className={'ww-nav-item' + (tab === label ? ' is-active' : '')}>
              <Icon size={17} strokeWidth={1.3} />
              <span>{short}</span>
            </button>
          ))}
        </nav>

        <div className="ww-side-card">
          <div className="ww-side-card-top"><Sparkles size={15} strokeWidth={1.3} /><b>Make tomorrow easier</b></div>
          <p>Personalise your routine for sharper, more useful recommendations.</p>
          <button type="button" className="ww-link" onClick={() => setTab('My Planner')}>Set up your routine <ArrowRight size={13} strokeWidth={1.4} /></button>
        </div>
      </aside>

      <div className="ww-stage">
        {/* Header */}
        <header className="ww-head">
          <div className="ww-head-l">
            <div className="ww-brand-m"><Mark size={20} /><span>WinterWise</span></div>
            <div className="ww-head-text">
              <p className="ww-eyebrow">{dateLabel()}</p>
              <h1 className="ww-head-title">{current?.label === 'Overview' ? greetingWord() : current?.label}</h1>
            </div>
          </div>

          <div className="ww-head-r">
            <button type="button" className="ww-iconbtn" onClick={() => setDark(!dark)}
              aria-pressed={dark} aria-label={`Switch to ${dark ? 'light' : 'dark'} mode`}
              title={`Switch to ${dark ? 'light' : 'dark'} mode`}>
              {dark ? <Sun size={17} strokeWidth={1.25} /> : <Moon size={17} strokeWidth={1.25} />}
            </button>
            <button type="button" className="ww-iconbtn ww-bell" aria-label="Notifications">
              <Bell size={17} strokeWidth={1.25} />
              <i aria-hidden="true" />
            </button>
            <button type="button" className="ww-loc" onClick={() => setLocationOpen(true)} title="Change location">
              <Navigation size={14} strokeWidth={1.4} />
              <span className="ww-loc-name">{coords?.name || 'Choose location'}</span>
              <ChevronDown size={14} strokeWidth={1.4} />
            </button>
            <div className="ww-avatar" aria-hidden="true">WW</div>
          </div>
        </header>

        <main className="ww-main">
          <div key={tab} className="ww-view">{view}</div>
        </main>
      </div>

      {/* Bottom dock — mobile */}
      <nav className="ww-dock" aria-label="Primary navigation">
        {nav.map(({ label, short, icon: Icon }) => (
          <button key={label} type="button" onClick={() => setTab(label)}
            aria-current={tab === label ? 'page' : undefined}
            className={tab === label ? 'is-active' : ''}>
            <Icon size={18} strokeWidth={1.25} />
            <span>{short}</span>
          </button>
        ))}
      </nav>

      {locationOpen && <LocationSheet close={() => coords && setLocationOpen(false)} select={selectLocation} />}
    </div>
  )
}

function Overview({ dark, setTab }: { dark: boolean; setTab: (x: Tab) => void }) {
  const ready = weather.temp !== null
  const lo = days.length ? Math.min(...days.map(d => d.min)) : 0
  const hi = days.length ? Math.max(...days.map(d => d.max)) : 1
  const span = Math.max(hi - lo, 1)
  const ink = dark ? '#dfe3f2' : '#2a2e3d'
  const tipBg = dark ? 'rgba(10,12,20,.94)' : 'rgba(255,255,255,.95)'
  const tipFg = dark ? '#eef0f7' : '#12141c'

  return (
    <>
      <PageHead
        eyebrow={`${weather.city}`}
        title={ready ? 'A gentle day ahead' : 'Select a location to begin'}
        text="Your weather, translated into a better day."
        aside={<span className="ww-source"><i />{weather.source}</span>}
      />

      {/* Hero + glance */}
      <section className="ww-hero-grid">
        <div className="ww-card ww-hero">
          <div className="ww-hero-aura" aria-hidden="true" />
          <div className="ww-hero-in">
            <p className="ww-eyebrow">Live forecast</p>
            <div className="ww-hero-temp">
              <span>{weather.temp ?? '—'}</span>
              {ready && <sup>°</sup>}
            </div>
            <div className="ww-hero-cond">
              <ConditionIcon text={weather.condition} size={22} />
              <span>{weather.condition}</span>
              {ready && <em>Feels like {weather.feels ?? '—'}°</em>}
            </div>
            <p className="ww-hero-note">Current conditions are model-based observations. Forecast values are labelled in the timeline.</p>
          </div>
          <div className="ww-metrics">
            <Metric icon={<Droplets size={16} strokeWidth={1.2} />} label="Humidity" val={weather.humidity === null ? '—' : `${weather.humidity}%`} />
            <Metric icon={<Wind size={16} strokeWidth={1.2} />} label="Wind" val={weather.wind === null ? '—' : `${weather.wind} km/h`} />
            <Metric icon={<Umbrella size={16} strokeWidth={1.2} />} label="Rain chance" val={weather.precip === null ? '—' : `${weather.precip}%`} />
            <Metric icon={<Activity size={16} strokeWidth={1.2} />} label="Air quality" val={weather.aqi || 'Unavailable'} />
          </div>
        </div>

        <div className="ww-card ww-glance">
          <div className="ww-card-h">
            <div>
              <h3 className="ww-h3">Today at a glance</h3>
              <p className="ww-sub">Live-forecast cues for a smoother day</p>
            </div>
          </div>
          <Insight
            icon={<Shirt size={17} strokeWidth={1.2} />}
            title={weather.precip !== null && weather.precip < 35 ? 'Laundry-friendly' : 'Check drying conditions'}
            text={weather.precip !== null ? `${weather.precip}% forecast rain probability in the next period` : 'Waiting for live forecast'}
          />
          <Insight
            icon={<Footprints size={17} strokeWidth={1.2} />}
            title={ready ? 'Outdoor conditions' : 'Activity guidance'}
            text={ready ? `${weather.temp}°C now · wind ${weather.wind ?? '—'} km/h` : 'Choose a location to calculate suitability'}
          />
          <Insight
            icon={<Moon size={17} strokeWidth={1.2} />}
            title="Daylight"
            text={weather.sunset !== '—' ? `Sunset at ${weather.sunset}` : 'Sunset unavailable'}
          />
          <div className="ww-sun">
            <span><Sunrise size={15} strokeWidth={1.2} />{weather.sunrise}</span>
            <span><Sunset size={15} strokeWidth={1.2} />{weather.sunset}</span>
          </div>
        </div>
      </section>

      {/* Temperature */}
      <section className="ww-card ww-chart-card">
        <div className="ww-card-h">
          <div>
            <h3 className="ww-h3">Today’s temperature</h3>
            <p className="ww-sub">Observed now · forecast for later hours</p>
          </div>
          <span className="ww-chart-now">{ready ? `${weather.temp}°` : '—'}</span>
        </div>
        <div className="ww-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={hourly} margin={{ top: 14, right: 6, left: 6, bottom: 0 }}>
              <defs>
                <linearGradient id="ww-area" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={ink} stopOpacity={0.2} />
                  <stop offset="100%" stopColor={ink} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" hide />
              <Tooltip
                cursor={{ stroke: ink, strokeOpacity: 0.25 }}
                contentStyle={{ background: tipBg, color: tipFg, border: 'none', borderRadius: 14, fontSize: 12, boxShadow: '0 18px 40px -20px rgba(0,0,0,.35)' }}
                labelStyle={{ color: tipFg, opacity: 0.6 }}
                formatter={(v) => [`${v}°C`, 'Temperature']}
              />
              <Area type="monotone" dataKey="v" stroke={ink} strokeWidth={1.3} fill="url(#ww-area)" dot={false} activeDot={{ r: 3.5, fill: ink, stroke: 'none' }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="ww-hours">
          {hourly.map((h, i) => (i % 3 === 0 ? <span key={`${h.t}-${i}`}>{h.t}</span> : null))}
        </div>
      </section>

      {/* Outlook + plan */}
      <section className="ww-split">
        <div className="ww-card">
          <div className="ww-card-h"><h3 className="ww-h3">7-day outlook</h3></div>
          {days.map((d, i) => (
            <div key={`${d.label}-${i}`} className="ww-day">
              <div className="ww-day-name"><b>{d.label}</b><small>{d.condition}</small></div>
              <div className="ww-range">
                <i style={{ left: `${((d.min - lo) / span) * 100}%`, width: `${Math.max(((d.max - d.min) / span) * 100, 4)}%` }} />
              </div>
              <div className="ww-day-temps"><span>{d.min}°</span><b>{d.max}°</b></div>
            </div>
          ))}
          {!days.length && <p className="ww-sub">Select a location to load the seven-day outlook.</p>}
        </div>

        <div className="ww-card ww-plan">
          <p className="ww-eyebrow">Daily plan</p>
          <h3 className="ww-h3">Plan with confidence</h3>
          <p className="ww-sub">Turn weather into an agenda that respects your routines and commitments.</p>
          <button type="button" className="ww-btn ww-btn-solid ww-btn-wide ww-plan-btn" onClick={() => setTab('My Planner')}>
            Build today’s plan <ArrowRight size={16} strokeWidth={1.4} />
          </button>
        </div>
      </section>
    </>
  )
}

function Metric({ icon, label, val }: { icon: any; label: string; val: string }) {
  return (
    <div className="ww-metric">
      <span>{icon}</span>
      <p>{label}</p>
      <b>{val}</b>
    </div>
  )
}

function Insight({ icon, title, text }: { icon: any; title: string; text: string }) {
  return (
    <div className="ww-insight">
      <span className="ww-insight-ic">{icon}</span>
      <div>
        <b>{title}</b>
        <span>{text}</span>
      </div>
    </div>
  )
}

function BetterActivities(props: any) {
  const [activityId, setActivityId] = useState('laundry')
  const [health, setHealth] = useState<any>(null)
  const [familyToast, setFamilyToast] = useState('')
  const ready = weather.temp !== null && weather.humidity !== null && weather.wind !== null

  useEffect(() => {
    if (!props.healthMode || activityId !== 'exercise' || !ready) { setHealth(null); return }
    const now = new Date().toTimeString().slice(0, 5)
    fetch('/api/health-guard/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: 'local-user', planned_walk_time: now, baseline_walk_time: now, sensitivity_level: 'normal', city: weather.city, demo_mode: false }),
    })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(setHealth)
      .catch(() => setHealth({ error: 'Health protection could not load. Please try again.' }))
  }, [props.healthMode, props.demoMode, activityId, ready, weather.city])

  const notifyFamily = () =>
    fetch('/api/health-guard/notify-family', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: 'local-user', risk_result: health }),
    })
      .then(r => setFamilyToast(r.ok ? 'Family alert sent' : 'Family alert could not be sent'))
      .catch(() => setFamilyToast('Family alert could not be sent'))

  return (
    <>
      <PageHead
        eyebrow="Activity intelligence"
        title="Decide what to do, with less guessing"
        text="Start with one real task. WinterWise explains the answer in everyday language and shows exactly which weather factors it used."
      />

      <section className="ww-card ww-health">
        <div className="ww-health-copy">
          <span className="ww-health-ic"><Activity size={17} strokeWidth={1.25} /></span>
          <div>
            <p className="ww-health-t">Cold Wave Health Protection</p>
            <p className="ww-sub">An extra cardiovascular-risk check for planned walks in cold, polluted conditions.</p>
          </div>
        </div>
        <div className="ww-health-ctl">
          <span className="ww-state">{props.healthMode ? 'On' : 'Off'}</span>
          <button type="button" role="switch" aria-checked={!!props.healthMode} aria-label="Cold Wave Health Protection"
            className={'ww-switch' + (props.healthMode ? ' on' : '')}
            onClick={() => props.setHealthMode(!props.healthMode)}>
            <span />
          </button>
        </div>
        {props.healthMode && (
          <label className="ww-demo">
            <input type="checkbox" checked={!!props.demoMode} onChange={e => props.setDemoMode(e.target.checked)} />
            <span>Demo mode · simulate a cold wave (−2°C, AQI 380)</span>
          </label>
        )}
      </section>

      <ActivitiesModule {...props} weather={weather} onActivityChange={setActivityId} />

      {props.healthMode && activityId === 'exercise' && (
        <HealthGuardPanel result={health} demoMode={false} toast={familyToast} onNotify={notifyFamily} />
      )}
    </>
  )
}

function BetterPlanner({ healthMode, demoMode }: any) {
  const [laundryMode, setLaundryMode] = useState<'indoor' | 'outdoor'>('outdoor')
  const [fixingId, setFixingId] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now())
  const [wake, setWake] = useState('')
  const [sleep, setSleep] = useState('')
  const [walk, setWalk] = useState('')
  const [laundry, setLaundry] = useState(false)
  const [commitments, setCommitments] = useState<any[]>([])
  const [title, setTitle] = useState('')
  const [commitTime, setCommitTime] = useState('')
  const [commitDuration, setCommitDuration] = useState('')
  const [plan, setPlan] = useState<any>(null)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [healthWarnings, setHealthWarnings] = useState<any>({})
  const [alerts, setAlerts] = useState<any[]>([])

  useEffect(() => {
    fetch('/api/profile').then(r => (r.ok ? r.json() : {})).then(p => {
      if (p.wake_time) setWake(p.wake_time)
      if (p.sleep_time) setSleep(p.sleep_time)
      if (p.walking_minutes) setWalk(String(p.walking_minutes))
      if (p.mode === 'indoor' || p.mode === 'outdoor') setLaundryMode(p.mode)
      setLaundry(Boolean(p.laundry_needed))
    }).catch(() => {})
    fetch('/api/routines').then(r => (r.ok ? r.json() : {})).then(r => setCommitments(Array.isArray(r.commitments) ? r.commitments : [])).catch(() => {})
  }, [])

  useEffect(() => {
    if (healthMode) fetch('/api/health-guard/alerts/local-user').then(r => (r.ok ? r.json() : { alerts: [] })).then(x => setAlerts(x.alerts || [])).catch(() => {})
  }, [healthMode])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  const complete = Boolean(wake && sleep && Number(walk) >= 10 && Number(walk) <= 180)

  const addCommitment = () => {
    if (!title.trim() || !commitTime || !commitDuration) return setNotice('Add a commitment name, start time, and duration first.')
    const added = { title: title.trim(), start_time: commitTime, duration_minutes: Number(commitDuration) }
    setCommitments(c => [...c, added])
    if (healthMode && /walk/i.test(added.title) && weather.city !== 'Choose a location') {
      fetch('/api/health-guard/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'local-user', planned_walk_time: added.start_time, baseline_walk_time: wake || added.start_time, sensitivity_level: 'normal', city: weather.city, demo_mode: demoMode }),
      })
        .then(r => (r.ok ? r.json() : Promise.reject()))
        .then(r => setHealthWarnings((x: any) => ({ ...x, [`${added.title}-${added.start_time}`]: r })))
        .catch(() => {})
    }
    setTitle(''); setCommitTime(''); setCommitDuration(''); setNotice('')
  }

  const generate = async () => {
    if (!wake || !sleep || !walk) return setNotice('Add your wake time, sleep time, and preferred walk duration first.')
    if (Number(walk) < 10 || Number(walk) > 180) return setNotice('Walk length must be between 10 and 180 minutes.')
    if (!weather.latitude) return setNotice('Choose a location first so we can use its live hourly forecast.')
    setLoading(true); setNotice('')
    try {
      const describeFailure = async (response: Response) => {
        try {
          const body = await response.json()
          return typeof body.detail === 'string' ? body.detail : body.detail ? JSON.stringify(body.detail) : `HTTP ${response.status}`
        } catch {
          return response.statusText || `HTTP ${response.status}`
        }
      }
      const forecastResponse = await fetch(`/api/weather/forecast?latitude=${weather.latitude}&longitude=${weather.longitude}`)
      if (!forecastResponse.ok) throw new Error(`Forecast request failed: ${await describeFailure(forecastResponse)}`)
      const forecast = await forecastResponse.json()
      const airByTime = forecast.air_quality_hourly || []
      const hours = forecast.hourly.filter((h: any) => !h.is_observed).slice(0, 24).map((h: any) => {
        const air = airByTime.find((airHour: any) => airHour.time === h.time)
        return {
          time: h.time, temperature: h.temperature, humidity: h.humidity, wind_kph: h.wind_kph,
          precipitation_probability: h.precipitation_probability, condition: h.condition,
          european_aqi: air?.european_aqi ?? null, pm2_5: air?.pm2_5 ?? null,
          cloud_cover: h.cloud_cover, solar_radiation_w_m2: h.solar_radiation_w_m2,
        }
      })
      const profile = { wake_time: wake, sleep_time: sleep, walking_minutes: Number(walk), laundry_needed: laundry, mode: laundryMode }
      await Promise.all([
        fetch('/api/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile) }),
        fetch('/api/routines', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ commitments }) }),
      ])
      const planResponse = await fetch('/api/planner/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: new Date().toISOString().slice(0, 10), profile, commitments, hourly: hours, forecast_fetched_at: forecast.timestamp }),
      })
      if (!planResponse.ok) throw new Error(`Planner request failed: ${await describeFailure(planResponse)}`)
      const next = await planResponse.json()
      setPlan(next)
      setFixingId(null)
    } catch (error: any) {
      setNotice(error.message ? `Could not generate the plan: ${error.message}` : 'Could not generate the plan. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  const reschedule = async (item: any, time: string) => {
    if (!time) return
    try {
      const response = await fetch('/api/planner/reschedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, item_id: item.id, new_time: time }),
      })
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (!data.updated) throw new Error(data.message || 'This item could not be moved.')
      setPlan(data.plan); setFixingId(null); setNotice('')
    } catch (error: any) {
      setNotice(error.message || 'The planner could not save that time.')
    }
  }

  const forecastFetchedAt = plan?.forecast_fetched_at ? new Date(plan.forecast_fetched_at).getTime() : null
  const forecastAge = forecastFetchedAt === null || !Number.isFinite(forecastFetchedAt) ? null : Math.max(0, Math.floor((now - forecastFetchedAt) / 60000))
  const forecastIsStale = Boolean(plan?.stale_forecast || (forecastAge !== null && forecastAge > 30))

  return (
    <>
      <PageHead
        eyebrow="My planner"
        title="A day shaped around your life"
        text="Fixed commitments stay fixed. We arrange the flexible moments around them, using the next 24 hours of live forecast."
      />

      <div className="ww-split-planner">
        {/* Setup column */}
        <section className="ww-card">
          <div className="ww-card-h">
            <div className="ww-step-badge"><CalendarDays size={18} strokeWidth={1.25} /></div>
            <div>
              <h3 className="ww-h3">Your day, in three steps</h3>
              <p className="ww-sub">Everything here is saved on this device.</p>
            </div>
          </div>

          <div className="ww-step">
            <div className="ww-step-h"><span className="ww-step-n">i.</span><span className="ww-step-t">Available hours</span></div>
            <div className="ww-grid2">
              <label className="ww-field"><span>Wake up</span><input value={wake} onChange={e => setWake(e.target.value)} type="time" /></label>
              <label className="ww-field"><span>Sleep</span><input value={sleep} onChange={e => setSleep(e.target.value)} type="time" /></label>
            </div>
            <label className="ww-field ww-mt"><span>Preferred walk length (minutes)</span>
              <input value={walk} onChange={e => setWalk(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="For example, 30" />
            </label>
            <label className="ww-check">
              <span><b>I need to do laundry</b><small>We’ll look for a lower-risk drying start.</small></span>
              <input checked={laundry} onChange={e => setLaundry(e.target.checked)} type="checkbox" />
            </label>
            {laundry && (
              <label className="ww-field ww-mt"><span>Drying mode</span>
                <select value={laundryMode} onChange={e => setLaundryMode(e.target.value as 'indoor' | 'outdoor')}>
                  <option value="outdoor">Outdoor</option>
                  <option value="indoor">Indoor</option>
                </select>
              </label>
            )}
          </div>

          <div className="ww-step">
            <div className="ww-step-h"><span className="ww-step-n">ii.</span><span className="ww-step-t">Fixed commitments</span></div>
            <p className="ww-sub" style={{ marginTop: 0 }}>Work, school, appointments, or anything the planner must not move automatically.</p>
            <div className="ww-commit-row">
              <label className="ww-field"><span>Name</span><input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Doctor appointment" /></label>
              <label className="ww-field"><span>Start</span><input value={commitTime} onChange={e => setCommitTime(e.target.value)} type="time" /></label>
              <label className="ww-field"><span>Minutes</span><input value={commitDuration} onChange={e => setCommitDuration(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="30" /></label>
            </div>
            <button type="button" onClick={addCommitment} className="ww-btn ww-btn-link ww-add">+ Add commitment</button>

            {commitments.length > 0 && (
              <div className="ww-list">
                {commitments.map((c, i) => {
                  const warning = healthWarnings[`${c.title}-${c.start_time}`]
                  return (
                    <div key={`${c.title}${i}`} className="ww-listitem">
                      <div className="ww-listitem-h">
                        <span><b>{c.start_time}</b> &nbsp;{c.title} · {c.duration_minutes} min</span>
                        <button type="button" className="ww-remove" aria-label={`Remove ${c.title}`} onClick={() => setCommitments(x => x.filter((_, n) => n !== i))}><X size={14} strokeWidth={1.3} /></button>
                      </div>
                      {(warning?.risk_level === 'high' || warning?.risk_level === 'critical') && (
                        <div className="ww-warnbox">
                          <b>This walk falls in a high-risk cold window.</b> Delay by {warning.recommended_delay_minutes} minutes?
                          {warning.alternative_window && (
                            <button type="button" onClick={() => setCommitments(xs => xs.map((item, n) => (n === i ? { ...item, start_time: warning.alternative_window.start } : item)))}>Reschedule</button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <button type="button" onClick={generate} disabled={!complete || loading} className="ww-btn ww-btn-solid ww-btn-wide" style={{ marginTop: 34 }}>
            {loading ? 'Creating your plan…' : 'Create my weather-aware plan'} <ArrowRight size={16} strokeWidth={1.4} />
          </button>
          {notice && <p role="status" className="ww-notice" style={{ textAlign: 'center' }}>{notice}</p>}

          {healthMode && (
            <div className="ww-alerts">
              <p className="ww-eyebrow">Family alert history</p>
              {alerts.length === 0
                ? <p className="ww-alert">No family alerts have been sent.</p>
                : alerts.slice(0, 3).map((alert: any, i: number) => (
                  <p key={i} className="ww-alert"><b>{alert.risk_level}</b> · {alert.delivery_mode} · {new Date(alert.created_at).toLocaleString()}</p>
                ))}
            </div>
          )}
        </section>

        {/* Timeline column */}
        <section className="ww-card">
          <div className="ww-card-h">
            <div>
              <h3 className="ww-h3">Your suggested timeline</h3>
              <p className="ww-sub">{plan ? 'Built from your saved details and the next 24 hours of forecast data.' : 'Complete the setup to generate a plan.'}</p>
            </div>
            <div className="ww-tl-head-r">
              {plan && <span className={'ww-age' + (forecastIsStale ? ' is-stale' : '')}>{forecastAge === null ? 'Update time unavailable' : `Updated ${forecastAge} min ago`}</span>}
              {plan && forecastIsStale && <button type="button" className="ww-btn ww-btn-ghost" onClick={generate} disabled={loading}>Refresh forecast</button>}
              <button type="button" className="ww-btn ww-btn-ghost" onClick={generate} disabled={!complete || loading}>{loading ? 'Replanning…' : 'Replan'}</button>
            </div>
          </div>

          {!plan ? (
            <div className="ww-empty">
              <div>
                <CalendarDays size={26} strokeWidth={1} style={{ color: 'var(--ink-3)' }} />
                <p className="ww-serif-lg" style={{ marginTop: 18 }}>No generic schedule here</p>
                <p className="ww-sub">Set your hours and commitments on the left. We’ll suggest only flexible tasks that fit around them, and explain every choice.</p>
              </div>
            </div>
          ) : (
            <>
              <p className="ww-explain"><b>How this plan works.</b> {plan.explanation}</p>
              <ol className="ww-tl">
                {plan.items.map((item: any) => {
                  const flagged = Boolean(item.warning || item.needs_attention)
                  return (
                    <li key={item.id} className={'ww-tl-item' + (item.fixed ? ' is-fixed' : '') + (flagged ? ' is-warn' : '')}>
                      <div className="ww-tl-time">{item.time || <small>Choose</small>}</div>
                      <div className="ww-tl-body">
                        <div className="ww-tl-top">
                          <span className="ww-tag">{item.fixed ? 'Fixed' : 'Flexible'}</span>
                          <span className="ww-tl-dur">{item.duration_minutes} min</span>
                        </div>
                        <h4 className="ww-tl-title">{item.title}</h4>
                        {flagged && <p role="status" className="ww-tl-warn">{item.warning || 'This activity needs your attention.'}</p>}
                        <details className="ww-why">
                          <summary>Why this time</summary>
                          <p>{item.reason}</p>
                          {item.factors?.length > 0 && (
                            <ul>{item.factors.slice(0, 2).map((factor: string, index: number) => <li key={index}>— {factor}</li>)}</ul>
                          )}
                        </details>
                        <div className="ww-tl-actions">
                          {flagged && (
                            <button type="button" className="ww-btn ww-btn-ghost ww-btn-solid"
                              onClick={() => (item.suggested_time ? reschedule(item, item.suggested_time) : setFixingId(item.id))}>
                              Fix{item.suggested_time ? ` · ${item.suggested_time}` : ''}
                            </button>
                          )}
                          {!item.fixed && (
                            <label className="ww-mini"><span>Move to</span>
                              <input defaultValue={item.time || ''} onBlur={e => reschedule(item, e.target.value)} type="time" />
                            </label>
                          )}
                          {fixingId === item.id && !item.suggested_time && (
                            <label className="ww-mini"><span>Choose time</span>
                              <input autoFocus defaultValue={item.time || ''} onBlur={e => reschedule(item, e.target.value)} type="time" />
                            </label>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ol>
              <p className="ww-plan-foot">Fixed commitments are never moved automatically. Use Fix to apply a weather suggestion, or choose a different time.</p>
            </>
          )}
        </section>
      </div>
    </>
  )
}

function Simulator() {
  const [q, setQ] = useState('')
  const [result, setResult] = useState<any>(null)
  const prompts = ['What if tomorrow is 5° colder?', 'What if rain starts at 4 PM?', 'What if I exercise at 7 AM?']

  const run = (text: string) => {
    if (weather.temp === null) { setResult({ error: 'Select a location first so the simulator can use your live conditions.' }); return }
    setQ(text)
    fetch('/api/simulator/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: text,
        base_weather: { temperature: weather.temp, humidity: weather.humidity, wind_kph: weather.wind, precipitation_probability: weather.precip ?? 0, condition: weather.condition },
      }),
    })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(setResult)
      .catch(() => setResult({ error: 'The simulator is unavailable. Ensure the backend is running.' }))
  }

  return (
    <>
      <PageHead
        eyebrow="What if?"
        title="Explore a different forecast"
        text="Every result is hypothetical and never changes your actual weather forecast."
      />
      <div className="ww-sim">
        <section className="ww-card ww-sim-side">
          <div className="ww-card-h">
            <div className="ww-step-badge"><Sparkles size={17} strokeWidth={1.25} /></div>
            <div>
              <h3 className="ww-h3">Try a scenario</h3>
              <p className="ww-sub">We’ll recalculate activities and your plan.</p>
            </div>
          </div>
          <div className="ww-prompts">
            {prompts.map(x => (
              <button key={x} type="button" className="ww-prompt" onClick={() => run(x)}>
                <span>{x}</span>
                <ArrowRight size={15} strokeWidth={1.2} />
              </button>
            ))}
          </div>
          <div className="ww-note"><b>Hypothetical mode.</b> Changes apply only to this simulation.</div>
        </section>

        <section className="ww-card ww-convo">
          <div className="ww-card-h">
            <div>
              <h3 className="ww-h3">Scenario conversation</h3>
              <p className="ww-sub">Ask about weather or schedule changes.</p>
            </div>
          </div>
          <div className="ww-convo-body">
            {!result ? (
              <div className="ww-empty" style={{ minHeight: 280 }}>
                <div>
                  <p className="ww-serif-lg">What would you like to test?</p>
                  <p className="ww-sub">Start with a weather or routine change.</p>
                </div>
              </div>
            ) : (
              <>
                {q && <div className="ww-msg-user">{q}</div>}
                <div className="ww-msg-ai">
                  <span className="ww-eyebrow">Hypothetical impact</span>
                  <p>{result.error || result.assistant_reply || result.explanation}</p>
                </div>
                {!result.error && (
                  <div className="ww-msg-stats">
                    <div><span>Temperature change</span><b>{result.changed_forecast?.temperature}°C</b></div>
                    <div><span>Laundry suitability</span><b className="ww-cap">{result.affected_activities?.[0]?.suitability || '—'}</b></div>
                  </div>
                )}
              </>
            )}
          </div>
          <form onSubmit={e => { e.preventDefault(); if (q.trim()) run(q) }} className="ww-convo-form">
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="e.g. What if humidity reaches 85%?" className="ww-input" />
            <button type="submit" className="ww-iconbtn is-solid" aria-label="Send"><ArrowRight size={16} strokeWidth={1.4} /></button>
          </form>
        </section>
      </div>
    </>
  )
}

function ImpactMapPage() {
  return (
    <>
      <PageHead
        eyebrow="Regional impact map"
        title={`Weather around ${weather.city}`}
        text="Live nearby forecast-grid values. They are not street-level measurements."
      />
      <section className="ww-card ww-mapcard">
        <BetterImpactMap />
      </section>
    </>
  )
}

function LocationSheet({ close, select }: { close: () => void; select: (x: { latitude: number; longitude: number; name: string }) => void }) {
  const [city, setCity] = useState('')
  const [results, setResults] = useState<any[]>([])
  const [error, setError] = useState('')
  const [locating, setLocating] = useState(false)

  useEffect(() => {
    if (city.trim().length < 2) { setResults([]); return }
    const t = setTimeout(() => {
      fetch(`/api/weather/geocode?query=${encodeURIComponent(city)}`)
        .then(r => (r.ok ? r.json() : Promise.reject()))
        .then(x => setResults(x.results))
        .catch(() => setError('City search is temporarily unavailable.'))
    }, 250)
    return () => clearTimeout(t)
  }, [city])

  const useCurrent = () => {
    if (!navigator.geolocation) { setError('Location is not available on this device. Search for a city instead.'); return }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      p => select({ latitude: p.coords.latitude, longitude: p.coords.longitude, name: 'Current location' }),
      () => { setError('Location permission was denied. Search for a city instead.'); setLocating(false) },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <div className="ww-scrim" onClick={e => { if (e.target === e.currentTarget) close() }}>
      <div className="ww-sheet" role="dialog" aria-modal="true" aria-labelledby="ww-loc-title">
        <div className="ww-sheet-h">
          <div>
            <p className="ww-eyebrow">Your location</p>
            <h2 id="ww-loc-title" className="ww-sheet-t">Where are you?</h2>
          </div>
          <button type="button" className="ww-iconbtn" onClick={close} aria-label="Close"><X size={16} strokeWidth={1.3} /></button>
        </div>
        <p className="ww-sub" style={{ marginTop: 18 }}>Choose a city to personalise your live forecast. Location permission is only requested if you choose it.</p>

        <button type="button" className="ww-btn ww-btn-solid ww-btn-wide ww-mt" onClick={useCurrent} disabled={locating}>
          <LocateFixed size={16} strokeWidth={1.3} />
          {locating ? 'Finding your location…' : 'Use my current location'}
        </button>

        <div className="ww-or">or</div>
        <input className="ww-input" autoFocus value={city}
          onChange={e => { setCity(e.target.value); setError('') }}
          placeholder="Search city or town" />

        <div className="ww-results">
          {results.map(r => (
            <button type="button" key={r.id ?? `${r.latitude}${r.longitude}`} className="ww-result"
              onClick={() => select({ latitude: r.latitude, longitude: r.longitude, name: [r.name, r.admin1, r.country].filter(Boolean).join(', ') })}>
              <span>{r.name}<small>{[r.admin1, r.country].filter(Boolean).join(', ')}</small></span>
              <ArrowRight size={15} strokeWidth={1.2} />
            </button>
          ))}
        </div>
        {error && <p className="ww-notice">{error}</p>}
        <p className="ww-foot">Powered by Open-Meteo geocoding. You can change this at any time.</p>
      </div>
    </div>
  )
}

function HealthGuardPanel({ result, demoMode, toast, onNotify }: any) {
  if (!result) return <section className="ww-card ww-risk is-pending"><p className="ww-sub">Checking the cold-wave health guard for this walk…</p></section>
  if (result.error) return <section className="ww-card ww-risk is-high"><p className="ww-notice">{result.error}</p></section>

  const level = ['low', 'moderate', 'high', 'critical'].includes(result.risk_level) ? result.risk_level : 'moderate'
  return (
    <section className={'ww-card ww-risk is-' + level}>
      <div className="ww-risk-h">
        <div>
          <p className="ww-eyebrow">Cold wave health protection</p>
          <h3 className="ww-risk-t"><span className="ww-risk-level">{result.risk_level}</span> risk <em>{result.risk_score}/100</em></h3>
          {demoMode && <span className="ww-simtag">Simulated cold-wave data</span>}
        </div>
        {result.recommended_delay_minutes > 0 && <span className="ww-chip">Delay {result.recommended_delay_minutes} min</span>}
      </div>

      <p className="ww-eyebrow ww-mt">Why</p>
      <ul className="ww-reasons">
        {result.reasons?.map((reason: string, i: number) => <li key={i}>{reason}</li>)}
      </ul>

      {result.alternative_window && (
        <p className="ww-alt"><b>Lower-risk alternative</b>{result.alternative_window.start}–{result.alternative_window.end}</p>
      )}

      <div className="ww-risk-actions">
        {['high', 'critical'].includes(result.risk_level) && (
          <button type="button" className="ww-btn ww-btn-solid" onClick={onNotify}>Notify family</button>
        )}
        {toast && <span className="ww-notice-ok">{toast}</span>}
      </div>
      <p className="ww-foot">A weather and air-quality precaution, not medical diagnosis or treatment advice.</p>
    </section>
  )
}