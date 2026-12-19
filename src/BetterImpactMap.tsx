import { useEffect, useMemo, useState } from "react";
import { geoCentroid, geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import { Search, Thermometer, Droplets, Wind, CloudRain, Sun, Gauge, Loader2 } from "lucide-react";
import "./modules.css";

const API = "http://localhost:8000/api/weather";
const WORLD_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

type Country = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  current: any;
};

type Location = {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
};

const scoreWeather = (w: any) => {
  let score = 100;
  const temp = w.apparent_temperature ?? w.temperature_2m;
  const rain = w.precipitation ?? 0;
  const wind = w.wind_speed_10m ?? 0;
  const humidity = w.relative_humidity_2m ?? 50;
  const uv = w.uv_index ?? 0;

  if (temp > 38) score -= 35;
  else if (temp > 33) score -= 20;
  else if (temp > 30) score -= 10;
  else if (temp < 5) score -= 25;
  else if (temp < 12) score -= 10;

  if (rain > 5) score -= 30;
  else if (rain > 1) score -= 15;
  if (wind > 50) score -= 25;
  else if (wind > 30) score -= 12;
  if (humidity > 85) score -= 10;
  if (uv > 10) score -= 15;
  else if (uv > 7) score -= 8;

  return Math.max(0, Math.min(100, score));
};

/* Muted semantic tones, resolved from the shared theme tokens. */
const getStatus = (score: number) =>
  score >= 70
    ? { label: "Good", color: "var(--good)" }
    : score >= 40
      ? { label: "Moderate", color: "var(--warn)" }
      : { label: "Bad", color: "var(--bad)" };

const format = (value: number | null | undefined, unit = "") =>
  value == null ? "—" : `${Math.round(value * 10) / 10}${unit}`;

function Tile({ icon: Icon, label, value }: any) {
  return (
    <div className="ww-tile">
      <span><Icon size={12} strokeWidth={1.3} style={{ verticalAlign: "-2px", marginRight: 6 }} />{label}</span>
      <b>{value}</b>
    </div>
  );
}

export default function BetterImpactMap() {
  const [countries, setCountries] = useState<any[]>([]);
  const [countryWeather, setCountryWeather] = useState<Record<string, Country>>({});
  const [location, setLocation] = useState<Location | null>(null);
  const [current, setCurrent] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [suggestions, setSuggestions] = useState<Location[]>([]);
  const [loadingWorld, setLoadingWorld] = useState(true);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [worldError, setWorldError] = useState("");
  const [queryError, setQueryError] = useState("");
  const [focus, setFocus] = useState<[number, number]>([0, 0]);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let active = true;

    const loadWorld = async () => {
      try {
        const worldResponse = await fetch(WORLD_URL);
        if (!worldResponse.ok) throw new Error("Unable to load world boundaries");
        const topology = await worldResponse.json();
        const geo = feature(topology, topology.objects.countries) as any;
        if (!active) return;

        setCountries(geo.features);

        const locations = geo.features.map((country: any) => {
          const [longitude, latitude] = geoCentroid(country);
          return {
            id: String(country.id),
            name: country.properties?.name || String(country.id),
            latitude,
            longitude
          };
        }).filter((x: any) =>
          Number.isFinite(x.latitude) && Number.isFinite(x.longitude)
        );

        const response = await fetch(`${API}/world`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ locations })
        });

        if (!response.ok) throw new Error("Unable to retrieve global weather data");
        const data = await response.json();

        if (!active) return;

        const weatherMap: Record<string, Country> = {};
        for (const country of data.countries ?? []) {
          weatherMap[String(country.id)] = country;
        }
        setCountryWeather(weatherMap);
      } catch (error) {
        if (active) setWorldError(error instanceof Error ? error.message : "Global weather loading failed");
      } finally {
        if (active) setLoadingWorld(false);
      }
    };

    loadWorld();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (search.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`${API}/geocode?query=${encodeURIComponent(search)}`);
        if (!response.ok) return;
        const data = await response.json();
        setSuggestions((data.results ?? []).map((x: any) => ({
          name: x.name,
          latitude: x.latitude,
          longitude: x.longitude,
          country: x.country,
          admin1: x.admin1
        })));
      } catch {
        setSuggestions([]);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [search]);

  const selectLocation = async (selected: Location) => {
    setLocation(selected);
    setSearch(selected.name);
    setSuggestions([]);
    setFocus([selected.longitude, selected.latitude]);
    setZoom(3.2);
    setLoadingLocation(true);
    setQueryError("");
    setCurrent(null);

    try {
      const params = new URLSearchParams({
        latitude: String(selected.latitude),
        longitude: String(selected.longitude)
      });

      const response = await fetch(`${API}/current?${params}`);
      if (!response.ok) throw new Error("Unable to retrieve selected-location weather");
      const data = await response.json();
      setCurrent(data.current);
    } catch (error) {
      setQueryError(error instanceof Error ? error.message : "Weather request failed");
    } finally {
      setLoadingLocation(false);
    }
  };

  const projection = useMemo(() => {
    const scale = 155 * zoom;
    return geoMercator()
      .scale(scale)
      .center(focus)
      .translate([600, 330]);
  }, [focus, zoom]);

  const path = useMemo(() => geoPath(projection), [projection]);

  const selectedScore = current ? scoreWeather(current) : null;
  const selectedStatus = selectedScore == null ? null : getStatus(selectedScore);

  const average = useMemo(() => {
    const scores = Object.values(countryWeather)
      .filter(x => x.current)
      .map(x => scoreWeather(x.current));
    return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  }, [countryWeather]);

  const sampleCount = Object.keys(countryWeather).length;

  return (
    <div className="ww-map">
      {/* Toolbar */}
      <div className="ww-map-toolbar">
        <div className="ww-map-search">
          <label className="ww-map-field">
            <Search size={16} strokeWidth={1.3} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search any city or location" />
          </label>
          {suggestions.length > 0 && (
            <div className="ww-map-sugg">
              {suggestions.map((item, i) => (
                <button type="button" key={`${item.latitude}-${item.longitude}-${i}`} onClick={() => selectLocation(item)}>
                  {item.name}
                  <small>{[item.admin1, item.country].filter(Boolean).join(", ")}</small>
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="ww-map-status">
          {loadingWorld
            ? <><Loader2 size={13} strokeWidth={1.4} className="ww-spin" /> Loading global weather</>
            : `${sampleCount} country weather samples`}
        </span>
      </div>

      <div className="ww-map-grid">
        {/* Map */}
        <section className="ww-map-stage">
          <div className="ww-map-title">
            <strong>{location ? location.name : "Global weather"}</strong>
            <span>{location ? "Focused on your search" : "Country colour shows suitability"}</span>
          </div>

          <svg viewBox="0 0 1200 660" preserveAspectRatio="xMidYMid meet">
            <defs>
              <radialGradient id="biGlow">
                <stop offset="0%" stopColor="var(--champagne)" stopOpacity=".16" />
                <stop offset="100%" stopColor="var(--champagne)" stopOpacity="0" />
              </radialGradient>
            </defs>
            <ellipse cx="600" cy="330" rx="570" ry="310" fill="url(#biGlow)" />
            {countries.map(country => {
              const result = countryWeather[String(country.id)];
              const score = result?.current ? scoreWeather(result.current) : null;
              const color = score == null ? "var(--ink-3)" : getStatus(score).color;
              return (
                <path
                  key={country.id}
                  className="ww-country"
                  d={path(country) || ""}
                  style={{ fill: color }}
                  fillOpacity={score == null ? 0.14 : 0.5}
                >
                  <title>
                    {country.properties?.name || "Country"}: {score == null ? "Weather unavailable" : `${getStatus(score).label} (${Math.round(score)})`}
                    {result?.current?.temperature_2m != null ? ` · ${result.current.temperature_2m}°C` : ""}
                  </title>
                </path>
              );
            })}
            {location && (() => {
              const point = projection(focus);
              if (!point) return null;
              return <g transform={`translate(${point[0]},${point[1]})`}>
                <circle r="16" style={{ fill: "var(--ink)" }} opacity=".1" />
                <circle r="5" style={{ fill: "var(--ink)", stroke: "var(--bg)" }} strokeWidth="2.5" />
              </g>;
            })()}
          </svg>

          <div className="ww-legend-box">
            <strong>Suitability</strong>
            <div className="ww-legend-bar" />
            <div className="ww-legend-labels"><span>Bad</span><span>Moderate</span><span>Good</span></div>
          </div>
        </section>

        {/* Side */}
        <aside className="ww-map-side">
          <section className="ww-card">
            <p className="ww-eyebrow">Global overview</p>
            <h3 className="ww-h3" style={{ marginTop: 10 }}>World conditions</h3>
            <p className="ww-sub">Average suitability across available country samples</p>
            <div className="ww-score">
              <div>
                <span>Global suitability</span>
                <b style={{ color: average == null ? "var(--ink-3)" : getStatus(average).color }}>{average == null ? "Loading" : getStatus(average).label}</b>
              </div>
              <div className="ww-score-n">{average == null ? "—" : Math.round(average)}</div>
            </div>
          </section>

          <section className="ww-card">
            <p className="ww-eyebrow">Selected location</p>
            <h3 className="ww-h3" style={{ marginTop: 10 }}>{location?.name || "Choose a location"}</h3>
            <p className="ww-sub">{[location?.admin1, location?.country].filter(Boolean).join(", ") || "Search to view local weather"}</p>

            {loadingLocation && <p className="ww-map-status" style={{ marginTop: 16 }}><Loader2 size={14} strokeWidth={1.4} className="ww-spin" /> Loading selected location…</p>}

            {current && <>
              <div className="ww-big-temp">{format(current.temperature, "°")}<small>Feels like {format(current.feels_like, "°")}</small></div>
              <p className="ww-sub">{current.condition}</p>
              <div className="ww-score">
                <div>
                  <span>Your location’s suitability</span>
                  <b style={{ color: selectedStatus?.color }}>{selectedStatus?.label}</b>
                </div>
                <div className="ww-score-n" style={{ color: selectedStatus?.color }}>{selectedScore}</div>
              </div>
            </>}

            <div className="ww-tiles">
              <Tile icon={Thermometer} label="Temperature" value={format(current?.temperature, "°C")} />
              <Tile icon={Thermometer} label="Feels like" value={format(current?.feels_like, "°C")} />
              <Tile icon={Droplets} label="Humidity" value={format(current?.humidity, "%")} />
              <Tile icon={Wind} label="Wind" value={format(current?.wind_kph, " km/h")} />
              <Tile icon={CloudRain} label="Precipitation" value={format(current?.precipitation, " mm")} />
              <Tile icon={Sun} label="UV index" value={format(current?.uv_index)} />
              <Tile icon={Gauge} label="European AQI" value={format(current?.european_aqi)} />
              <Tile icon={Droplets} label="PM2.5" value={format(current?.pm2_5, " µg/m³")} />
            </div>
          </section>

          {worldError && <p className="ww-notice">{worldError}</p>}
          {queryError && <p className="ww-notice">{queryError}</p>}
          <p className="ww-src">Weather: Open-Meteo Forecast API. Country boundaries: World Atlas. Colours show country-centroid weather suitability.</p>
        </aside>
      </div>
    </div>
  );
}