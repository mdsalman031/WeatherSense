import { ArrowRight, BriefcaseBusiness, CalendarDays, MapPin, Sunrise } from 'lucide-react'

type Props = {
  onPick: (module: 'daily' | 'commute') => void
}

export default function PlannerLanding({ onPick }: Props) {
  return (
    <>
      <header className="ww-pagehead">
        <div>
          <p className="ww-eyebrow">My planner</p>
          <h2 className="ww-title">Two planners, two purposes</h2>
          <p className="ww-lede">
            Each planner solves a different problem. They save separately and
            never overwrite each other.
          </p>
        </div>
      </header>

      <div className="ww-planner-landing">
        <button
          type="button"
          className="ww-planner-card"
          onClick={() => onPick('daily')}
        >
          <span className="ww-planner-card-ic"><CalendarDays size={22} strokeWidth={1.25} /></span>
          <h3 className="ww-planner-card-t">Daily Activity Planner</h3>
          <p className="ww-planner-card-d">
            Organise your everyday activities around your routine and find the
            most suitable time to complete each one.
          </p>
          <ul className="ww-planner-card-list">
            <li>Daily routine configuration</li>
            <li>Fixed commitments</li>
            <li>Selected activities</li>
            <li>Generate a weather-aware daily plan</li>
          </ul>
          <span className="ww-planner-card-cta">
            Open Daily Activity Planner <ArrowRight size={14} strokeWidth={1.4} />
          </span>
        </button>

        <button
          type="button"
          className="ww-planner-card"
          onClick={() => onPick('commute')}
        >
          <span className="ww-planner-card-ic"><BriefcaseBusiness size={22} strokeWidth={1.25} /></span>
          <h3 className="ww-planner-card-t">Smart Commute Planner</h3>
          <p className="ww-planner-card-d">
            Find the most suitable time to start your journey based on weather
            conditions and your required arrival time.
          </p>
          <ul className="ww-planner-card-list">
            <li>Commute profile configuration</li>
            <li>Travel duration and mode</li>
            <li>Arrival or departure constraints</li>
            <li>Weather-based departure recommendations</li>
          </ul>
          <span className="ww-planner-card-cta">
            Open Smart Commute Planner <ArrowRight size={14} strokeWidth={1.4} />
          </span>
        </button>
      </div>
    </>
  )
}