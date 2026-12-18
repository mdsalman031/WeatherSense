# WinterWise

WinterWise turns forecast data into practical everyday decisions: activity suitability, a weather-aware routine, hypothetical changes, and regional conditions.

## Run locally

Frontend (Node 20+):

```bash
npm install
npm run dev
```

Backend (Python 3.11+):

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The Vite dev server proxies `/api` to FastAPI at port 8000. API documentation is available at `http://localhost:8000/docs`.

## Data and accuracy

Weather, hourly and daily forecasts, geocoding, and air-quality values are fetched live from Open-Meteo. The backend caches requests briefly to reduce provider load and returns an explicit error when the provider is unavailable—it does not substitute sample data. Open-Meteo air quality data uses CAMS model output and should be interpreted as an area-level forecast. Commute traffic uses TomTom Traffic Flow when `TOMTOM_API_KEY` is configured, is cached for 10 minutes per location, and falls back to clearly labelled demo data without a key. Traffic is not queried for departures more than two hours away. Official alerts remain unavailable until a provider is configured.

The Activities engine ranks hourly forecast slots with activity-specific weather factors. Laundry estimates assume a 5 kg, normally spaced load and a one-hour wash cycle, then adjust a broad duration range for fabric, humidity, temperature, wind, sunlight, load size, and indoor airflow. They are planning estimates, not measured drying times. Commute recommendations do not invent routes, traffic, or travel-time changes; the duration shown is the user's own estimate.

The Activities page uses Open-Meteo forecast and air-quality responses only, refreshes recommendations every 10 minutes, and shows provider-missing values as unavailable. It does not display simulated traffic or sample weather.

## Architecture

- `src/App.tsx`: responsive React experience and interactive state.
- `src/ActivitiesModule.tsx`: weather-aware activity selection, preferences, and recommendation details.
- `backend/app/routers`: weather, activities, and intelligence endpoints.
- `backend/app/services/activity_engine.py`: activity-specific hourly scoring, window ranking, and transparent drying-time ranges.
- `backend/app/services/activity.py`: compact activity scoring used by the existing simulator and activity API.
- `backend/tests`: activity-engine regression tests.

## API

`GET /api/weather/current`, `/forecast`, `/nearby`, `/api/activities`, `/api/activities/{activity_id}`; `POST /api/traffic/flow`, `/api/activities/time-windows`, `/api/activities/laundry/estimate`, `/api/activities/commute/evaluate`, `/api/activities/exercise/evaluate`, `/api/activities/home-comfort/evaluate`, `/api/activities/condensation/evaluate`, `/api/activities/health-comfort/evaluate`, `/api/activities/evaluate`, `/api/activities/estimate`, `/api/planner/generate`, `/api/simulator/run`, `/api/simulator/chat`; `GET /api/map/layers`.
