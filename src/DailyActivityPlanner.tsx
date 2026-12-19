import { useEffect, useState } from 'react'
import { ArrowRight, CalendarDays, Check, Clock, Plus, RefreshCw, Trash2, X } from 'lucide-react'

// weather is exposed as a global by App.tsx in the existing code — preserve that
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
  healthMode: boolean
  demoMode: boolean
  onBack: () => void
  weather: WeatherProp
}
type Routine = {
  wake_time: string
  sleep_time: string
  breakfast_time: string | null
  lunch_time: string | null
  dinner_time: string | null
  personal_blocks: { label: string; start_time: string; end_time: string }[]
}

type Commitment = {
  id?: string
  name: string
  start_time: string
  end_time: string
  days_of_week: string[]
  location?: string | null
  description?: string | null
}

type ActivityDef = {
  id: string
  name: string
  category: 'fitness' | 'household' | 'responsibilities' | 'personal'
  duration_minutes: number
  indoor: boolean
  weather_sensitive: boolean
  preferred_conditions?: string | null
  preferred_windows: string[]
}

type PlanItem = {
  id: string
  time?: string | null
  end_time?: string | null
  title: string
  activity_id?: string | null
  duration_minutes: number
  fixed: boolean
  reason: string
  factors: string[]
  score?: number | null
  needs_attention: boolean
  warning?: string | null
  suggested_time?: string | null
  status: 'pending' | 'completed' | 'skipped'
  user_modified: boolean
}

type Plan = {
  date: string
  items: PlanItem[]
  explanation: string
  generated_at: string
  forecast_fetched_at?: string | null
  stale_forecast: boolean
}

const emptyRoutine: Routine = {
  wake_time: '',
  sleep_time: '',
  breakfast_time: null,
  lunch_time: null,
  dinner_time: null,
  personal_blocks: [],
}

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const DAY_LABELS: Record<string, string> = {
  mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu',
  fri: 'Fri', sat: 'Sat', sun: 'Sun',
}

export default function DailyActivityPlanner({ healthMode, demoMode, onBack, weather }: Props) {
  const [routine, setRoutine] = useState<Routine>(emptyRoutine)
  const [commitments, setCommitments] = useState<Commitment[]>([])
  const [catalog, setCatalog] = useState<ActivityDef[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [durations, setDurations] = useState<Record<string, number>>({})
  const [plan, setPlan] = useState<Plan | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [step, setStep] = useState<'routine' | 'commitments' | 'activities' | 'plan'>('routine')

  // new commitment draft
  const [newCommit, setNewCommit] = useState<Commitment>({
    name: '', start_time: '', end_time: '', days_of_week: [],
  })

  // ── Load saved data on mount ──────────────────────────────────────────
  useEffect(() => {
    fetch('/api/planner/daily/catalog')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => setCatalog(d.activities || []))
      .catch(() => {})

    fetch('/api/planner/daily/routine')
    .then(r => r.ok ? r.json() : Promise.reject())
    .then((d: Partial<Routine>) => {
      if (d && typeof d === 'object' && typeof d.wake_time === 'string' && d.wake_time) {
        setRoutine({ ...emptyRoutine, ...d })
      }
    })
    .catch(() => {})

    fetch('/api/planner/daily/commitments')
      .then(r => r.ok ? r.json() : { commitments: [] })
      .then(d => setCommitments(d.commitments || []))
      .catch(() => {})

    fetch('/api/planner/daily/activities')
      .then(r => r.ok ? r.json() : { activity_ids: [], duration_overrides: {} })
      .then(d => {
        setSelectedIds(d.activity_ids || [])
        setDurations(d.duration_overrides || {})
      })
      .catch(() => {})

    // Try loading today's saved plan
    const today = new Date().toISOString().slice(0, 10)
    fetch(`/api/planner/daily/plan?date=${today}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setPlan(d) })
      .catch(() => {})
  }, [])

  // ── Save routine ──────────────────────────────────────────────────────
  const saveRoutine = async () => {
    if (!routine.wake_time || !routine.sleep_time) {
      setNotice('Set wake-up and sleep times first.')
      return false
    }
    setSaving(true)
    try {
      const r = await fetch('/api/planner/daily/routine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(routine),
      })
      if (!r.ok) throw new Error()
      setNotice('Routine saved.')
      return true
    } catch {
      setNotice('Could not save routine.')
      return false
    } finally {
      setSaving(false)
    }
  }

  // ── Commitments ───────────────────────────────────────────────────────
  const addCommitment = () => {
    if (!newCommit.name.trim() || !newCommit.start_time || !newCommit.end_time) {
      setNotice('Add a name, start time, and end time first.')
      return
    }
    const next = [...commitments, { ...newCommit, id: `c-${Date.now()}` }]
    setCommitments(next)
    setNewCommit({ name: '', start_time: '', end_time: '', days_of_week: [] })
    persistCommitments(next)
  }

  const persistCommitments = async (list: Commitment[]) => {
    setSaving(true)
    try {
      await fetch('/api/planner/daily/commitments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commitments: list }),
      })
    } catch {
      setNotice('Could not save commitments.')
    } finally {
      setSaving(false)
    }
  }

  const removeCommitment = (idx: number) => {
    const next = commitments.filter((_, i) => i !== idx)
    setCommitments(next)
    persistCommitments(next)
  }

  const toggleDay = (day: string) => {
    setNewCommit(c => ({
      ...c,
      days_of_week: c.days_of_week.includes(day)
        ? c.days_of_week.filter(d => d !== day)
        : [...c.days_of_week, day],
    }))
  }

  // ── Activities ────────────────────────────────────────────────────────
  const toggleActivity = (id: string) => {
    setSelectedIds(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
      // Persist selection + durations
      fetch('/api/planner/daily/activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activity_ids: next,
          duration_overrides: durations,
        }),
      }).catch(() => {})
      return next
    })
  }

  const setDuration = (id: string, minutes: number) => {
    setDurations(prev => {
      const next = { ...prev, [id]: minutes }
      fetch('/api/planner/daily/activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activity_ids: selectedIds,
          duration_overrides: next,
        }),
      }).catch(() => {})
      return next
    })
  }

  // ── Generate plan ─────────────────────────────────────────────────────
  const generatePlan = async () => {
    if (!weather?.latitude || !weather?.longitude) {
      setNotice('Choose a location first so we can use its live hourly forecast.')
      return
    }
    if (!routine.wake_time || !routine.sleep_time) {
      setNotice('Save your routine first.')
      return
    }
    if (selectedIds.length === 0) {
      setNotice('Select at least one activity to schedule.')
      return
    }
    setLoading(true)
    setNotice('')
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
            cloud_cover: h.cloud_cover,
            solar_radiation_w_m2: h.solar_radiation_w_m2,
          }
        })

      const r = await fetch('/api/planner/daily/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: 'local-user',
          date: new Date().toISOString().slice(0, 10),
          routine,
          commitments,
          selected_activities: {
            activity_ids: selectedIds,
            duration_overrides: durations,
          },
          hourly: hours,
          forecast_fetched_at: forecast.timestamp,
        }),
      })
      if (!r.ok) throw new Error('Plan generation failed')
      const data = await r.json()
      setPlan(data)
      setStep('plan')
    } catch (e: any) {
      setNotice(e.message || 'Could not generate the plan.')
    } finally {
      setLoading(false)
    }
  }

  // ── Item actions ──────────────────────────────────────────────────────
  const updateItem = async (
  itemId: string,
  action: 'complete' | 'skip' | 'reset' | 'reschedule',
  newTime?: string,
)=> {
    if (!plan) return
    try {
      const r = await fetch('/api/planner/daily/item/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: 'local-user',
          date: plan.date,
          item_id: itemId,
          action,
          new_time: newTime,
        }),
      })
      if (!r.ok) throw new Error()
      const data = await r.json()
      setPlan(data.plan)
    } catch {
      setNotice('Could not update the plan.')
    }
  }

  const categoryLabels: Record<string, string> = {
    fitness: 'Health & Fitness',
    household: 'Household Activities',
    responsibilities: 'Daily Responsibilities',
    personal: 'Personal Activities',
  }

  return (
    <>
      <header className="ww-pagehead">
        <div>
          <p className="ww-eyebrow">Daily Activity Planner</p>
          <h2 className="ww-title">A day shaped around your life</h2>
          <p className="ww-lede">
            Fixed commitments stay fixed. We arrange flexible activities in
            the best weather slots around them.
          </p>
        </div>
        <button type="button" className="ww-btn ww-btn-ghost" onClick={onBack}>
          ← All planners
        </button>
      </header>

      {/* Step nav */}
      <div className="ww-dap-steps">
        {(['routine', 'commitments', 'activities', 'plan'] as const).map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => setStep(s)}
            className={'ww-dap-step' + (step === s ? ' is-active' : '')}
          >
            <span className="ww-dap-step-n">{i + 1}</span>
            <span className="ww-dap-step-l">
              {s === 'routine' ? 'Routine'
                : s === 'commitments' ? 'Commitments'
                : s === 'activities' ? 'Activities'
                : 'Plan'}
            </span>
          </button>
        ))}
      </div>

      {notice && <p className="ww-notice">{notice}</p>}

      {/* ── Step 1: Routine ──────────────────────────────────────── */}
      {step === 'routine' && (
        <section className="ww-card">
          <div className="ww-card-h">
            <div>
              <h3 className="ww-h3">Your daily routine</h3>
              <p className="ww-sub">These timings establish your available hours.</p>
            </div>
          </div>

          <div className="ww-grid2">
            <label className="ww-field">
              <span>Wake up</span>
              <input type="time" value={routine.wake_time}
                onChange={e => setRoutine(r => ({ ...r, wake_time: e.target.value }))} />
            </label>
            <label className="ww-field">
              <span>Sleep</span>
              <input type="time" value={routine.sleep_time}
                onChange={e => setRoutine(r => ({ ...r, sleep_time: e.target.value }))} />
            </label>
          </div>

          <h4 className="ww-sub" style={{ marginTop: 22, marginBottom: 8 }}>Optional meal times</h4>
          <div className="ww-grid3">
            <label className="ww-field">
              <span>Breakfast</span>
              <input type="time" value={routine.breakfast_time || ''}
                onChange={e => setRoutine(r => ({ ...r, breakfast_time: e.target.value || null }))} />
            </label>
            <label className="ww-field">
              <span>Lunch</span>
              <input type="time" value={routine.lunch_time || ''}
                onChange={e => setRoutine(r => ({ ...r, lunch_time: e.target.value || null }))} />
            </label>
            <label className="ww-field">
              <span>Dinner</span>
              <input type="time" value={routine.dinner_time || ''}
                onChange={e => setRoutine(r => ({ ...r, dinner_time: e.target.value || null }))} />
            </label>
          </div>

          <div style={{ marginTop: 22 }}>
            <h4 className="ww-sub" style={{ marginBottom: 8 }}>Personal time blocks</h4>
            {routine.personal_blocks.map((pb, i) => (
              <div key={i} className="ww-dap-block">
                <input value={pb.label} placeholder="Label"
                  onChange={e => setRoutine(r => ({
                    ...r,
                    personal_blocks: r.personal_blocks.map((x, idx) =>
                      idx === i ? { ...x, label: e.target.value } : x),
                  }))} />
                <input type="time" value={pb.start_time}
                  onChange={e => setRoutine(r => ({
                    ...r,
                    personal_blocks: r.personal_blocks.map((x, idx) =>
                      idx === i ? { ...x, start_time: e.target.value } : x),
                  }))} />
                <input type="time" value={pb.end_time}
                  onChange={e => setRoutine(r => ({
                    ...r,
                    personal_blocks: r.personal_blocks.map((x, idx) =>
                      idx === i ? { ...x, end_time: e.target.value } : x),
                  }))} />
                <button type="button" className="ww-remove"
                  onClick={() => setRoutine(r => ({
                    ...r,
                    personal_blocks: r.personal_blocks.filter((_, idx) => idx !== i),
                  }))}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button type="button" className="ww-btn ww-btn-link"
              onClick={() => setRoutine(r => ({
                ...r,
                personal_blocks: [...r.personal_blocks, {
                  label: '', start_time: '12:00', end_time: '13:00',
                }],
              }))}>
              + Add personal block
            </button>
          </div>

          <div style={{ marginTop: 24, display: 'flex', gap: 10 }}>
            <button type="button" className="ww-btn ww-btn-solid" onClick={saveRoutine} disabled={saving}>
              {saving ? 'Saving…' : 'Save routine'}
            </button>
            <button type="button" className="ww-btn ww-btn-ghost" onClick={() => setStep('commitments')}>
              Next: Commitments →
            </button>
          </div>
        </section>
      )}

      {/* ── Step 2: Commitments ──────────────────────────────────── */}
      {step === 'commitments' && (
        <section className="ww-card">
          <div className="ww-card-h">
            <div>
              <h3 className="ww-h3">Fixed commitments</h3>
              <p className="ww-sub">The planner never schedules over these.</p>
            </div>
          </div>

          <div className="ww-dap-commit-form">
            <label className="ww-field">
              <span>Name</span>
              <input value={newCommit.name} placeholder="e.g. College"
                onChange={e => setNewCommit(c => ({ ...c, name: e.target.value }))} />
            </label>
            <label className="ww-field">
              <span>Start</span>
              <input type="time" value={newCommit.start_time}
                onChange={e => setNewCommit(c => ({ ...c, start_time: e.target.value }))} />
            </label>
            <label className="ww-field">
              <span>End</span>
              <input type="time" value={newCommit.end_time}
                onChange={e => setNewCommit(c => ({ ...c, end_time: e.target.value }))} />
            </label>
          </div>

          <div className="ww-dap-days">
            {DAYS.map(d => (
              <button
                key={d}
                type="button"
                className={'ww-dap-day' + (newCommit.days_of_week.includes(d) ? ' is-on' : '')}
                onClick={() => toggleDay(d)}
              >
                {DAY_LABELS[d]}
              </button>
            ))}
          </div>

          <button type="button" className="ww-btn ww-btn-link" onClick={addCommitment}>
            <Plus size={14} /> Add commitment
          </button>

          {commitments.length > 0 && (
            <ul className="ww-dap-commit-list">
              {commitments.map((c, i) => (
                <li key={i}>
                  <div>
                    <b>{c.start_time} – {c.end_time}</b>
                    <span>{c.name}</span>
                    {c.days_of_week.length > 0 && (
                      <span className="ww-dap-commit-days">
                        {c.days_of_week.map(d => DAY_LABELS[d]).join(' · ')}
                      </span>
                    )}
                  </div>
                  <button type="button" className="ww-remove" onClick={() => removeCommitment(i)}>
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div style={{ marginTop: 24 }}>
            <button type="button" className="ww-btn ww-btn-ghost" onClick={() => setStep('activities')}>
              Next: Activities →
            </button>
          </div>
        </section>
      )}

      {/* ── Step 3: Activities ───────────────────────────────────── */}
      {step === 'activities' && (
        <section className="ww-card">
          <div className="ww-card-h">
            <div>
              <h3 className="ww-h3">Pick your activities</h3>
              <p className="ww-sub">Defaults are preconfigured. Adjust durations if you like.</p>
            </div>
          </div>

          {Object.entries(categoryLabels).map(([cat, label]) => {
            const items = catalog.filter(a => a.category === cat)
            if (items.length === 0) return null
            return (
              <div key={cat} className="ww-dap-cat">
                <h4 className="ww-eyebrow">{label}</h4>
                <div className="ww-dap-act-grid">
                  {items.map(a => {
                    const selected = selectedIds.includes(a.id)
                    const duration = durations[a.id] ?? a.duration_minutes
                    return (
                      <div key={a.id} className={'ww-dap-act' + (selected ? ' is-selected' : '')}>
                        <label className="ww-dap-act-head">
                          <input type="checkbox" checked={selected}
                            onChange={() => toggleActivity(a.id)} />
                          <span><b>{a.name}</b></span>
                        </label>
                        <p className="ww-dap-act-desc">
                          {a.indoor ? 'Indoor' : 'Outdoor'}
                          {a.weather_sensitive ? ' · weather-sensitive' : ' · weather-independent'}
                        </p>
                        {selected && (
                          <label className="ww-dap-act-dur">
                            <span>Duration</span>
                            <input type="number" min={5} max={240} value={duration}
                              onChange={e => setDuration(a.id, Number(e.target.value))} />
                            <span>min</span>
                          </label>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}

          <div style={{ marginTop: 24, display: 'flex', gap: 10 }}>
            <button type="button" className="ww-btn ww-btn-solid"
              onClick={generatePlan} disabled={loading}>
              {loading ? 'Generating…' : 'Generate my plan'}
              <ArrowRight size={14} />
            </button>
            <button type="button" className="ww-btn ww-btn-ghost" onClick={() => setStep('plan')}>
              View plan →
            </button>
          </div>
        </section>
      )}

      {/* ── Step 4: Plan ─────────────────────────────────────────── */}
      {step === 'plan' && (
        <section className="ww-card">
          <div className="ww-card-h">
            <div>
              <h3 className="ww-h3">Your daily plan</h3>
              <p className="ww-sub">
                {plan
                  ? `${plan.date} · generated ${new Date(plan.generated_at).toLocaleTimeString()}`
                  : 'No plan yet — generate one from the Activities tab.'}
              </p>
            </div>
            {plan && (
              <button type="button" className="ww-btn ww-btn-ghost" onClick={generatePlan} disabled={loading}>
                <RefreshCw size={14} /> Regenerate
              </button>
            )}
          </div>

          {!plan ? (
            <div className="ww-empty">
              <div>
                <CalendarDays size={26} strokeWidth={1} style={{ color: 'var(--ink-3)' }} />
                <p className="ww-serif-lg" style={{ marginTop: 18 }}>No plan yet</p>
                <p className="ww-sub">
                  Complete the routine, commitments, and activity steps, then
                  generate.
                </p>
              </div>
            </div>
          ) : (
            <>
              <p className="ww-explain"><b>How this plan works.</b> {plan.explanation}</p>
              <ol className="ww-tl">
                {plan.items.map(item => {
                  const flagged = item.needs_attention || item.warning
                  const statusClass =
                    item.status === 'completed' ? ' is-done'
                    : item.status === 'skipped' ? ' is-skipped'
                    : ''
                  return (
                    <li key={item.id} className={
                      'ww-tl-item' + (item.fixed ? ' is-fixed' : '')
                      + (flagged ? ' is-warn' : '') + statusClass
                    }>
                      <div className="ww-tl-time">{item.time || '—'}</div>
                      <div className="ww-tl-body">
                        <div className="ww-tl-top">
                          <span className="ww-tag">{item.fixed ? 'Fixed' : 'Flexible'}</span>
                          <span className="ww-tl-dur">{item.duration_minutes} min</span>
                          {item.score != null && !(catalog.find(a => a.id === item.activity_id)?.indoor) && (
                                <span className="ww-tl-score">{item.score.toFixed(0)}/100</span>
                            )}
                        </div>
                        <h4 className="ww-tl-title">{item.title}</h4>
                        {item.end_time && (
                          <p className="ww-tl-time-range">
                            <Clock size={12} /> {item.time} – {item.end_time}
                          </p>
                        )}
                        {flagged && <p role="status" className="ww-tl-warn">{item.warning}</p>}
                        <details className="ww-why">
                          <summary>Why this time</summary>
                          <p>{item.reason}</p>
                          {item.factors.length > 0 && (
                            <ul>
                              {item.factors.map((f, i) => <li key={i}>— {f}</li>)}
                            </ul>
                          )}
                        </details>
                        {!item.fixed && (
                          <div className="ww-tl-actions">
                            {item.status === 'pending' && (
                              <>
                                <button type="button" className="ww-btn ww-btn-ghost"
                                  onClick={() => updateItem(item.id, 'complete')}>
                                  <Check size={13} /> Done
                                </button>
                                <button type="button" className="ww-btn ww-btn-ghost"
                                  onClick={() => updateItem(item.id, 'skip')}>
                                  Skip
                                </button>
                              </>
                            )}
                            {(item.status === 'completed' || item.status === 'skipped') && (
                              <button type="button" className="ww-btn ww-btn-ghost"
                                onClick={() => updateItem(item.id, 'reset')}>
                                Undo
                              </button>
                            )}
                            <label className="ww-mini">
                              <span>Move to</span>
                              <input type="time" defaultValue={item.time || ''}
                                onBlur={e => {
                                  if (e.target.value && e.target.value !== item.time) {
                                    updateItem(item.id, "reschedule", e.target.value)
                                  }
                                }} />
                            </label>
                          </div>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ol>
              <p className="ww-plan-foot">
                Fixed commitments are never moved. Use Done / Skip / Move to
                mark or adjust flexible activities. Your changes are saved.
              </p>
            </>
          )}
        </section>
      )}
    </>
  )
}