from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from .routers import weather, intelligence, health_guard, traffic, activities
from .routers import planning as planning_router
from .routers import simulator as simulator_router
load_dotenv()
app = FastAPI(title='WinterWise API', version='0.1.0', description='Explainable weather intelligence for daily planning.')
app.add_middleware(CORSMiddleware, allow_origins=['http://localhost:5173'], allow_credentials=True, allow_methods=['*'], allow_headers=['*'])
app.include_router(weather.router, prefix='/api/weather', tags=['weather'])
app.include_router(intelligence.router, prefix='/api', tags=['intelligence'])
app.include_router(health_guard.router, prefix='/api/health-guard', tags=['cold-wave health protection'])
app.include_router(traffic.router, prefix='/api/traffic', tags=['traffic'])
app.include_router(activities.router, prefix='/api/activities', tags=['activities'])
app.include_router(planning_router.router, prefix='/api', tags=['planning'])
app.include_router(simulator_router.router, prefix='/api/simulator-v2', tags=['simulator-v2'])
@app.get('/api/health')
def health(): return {'status':'ok'}
