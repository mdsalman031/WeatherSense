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
import PlannerLanding from './PlannerLanding'
import DailyActivityPlanner from './DailyActivityPlanner'
import SmartCommutePlanner from './SmartCommutePlanner'
import WeatherSimulator from './WeatherSimulator'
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
    : tab === 'What If?' ? <WeatherSimulator weather={weather} />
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
  const [module, setModule] = useState<'landing' | 'daily' | 'commute'>('landing')
  return (
    <>
      {module === 'landing' && <PlannerLanding onPick={m => setModule(m)} />}
      {module === 'daily' && (
        <DailyActivityPlanner
          healthMode={healthMode}
          demoMode={demoMode}
          onBack={() => setModule('landing')}
          weather={weather}
        />
      )}
      {module === 'commute' && (
        <SmartCommutePlanner
          onBack={() => setModule('landing')}
          weather={weather}
        />
      )}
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