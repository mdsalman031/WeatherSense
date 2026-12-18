// @ts-nocheck
import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowRight, Bell, Bike, CalendarDays, ChevronDown, CloudRain, CloudSun, Droplets, Footprints, Home, LocateFixed, Map, Menu, Moon, MoreHorizontal, Navigation, Shirt, Sparkles, Sun, Sunrise, Sunset, Thermometer, Umbrella, Wind, X, Zap } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts'
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip as MapTooltip } from 'react-leaflet'
import ActivitiesModule from './ActivitiesModule'
import './styles.css'

type Tab = 'Overview'|'Activities'|'My Planner'|'What If?'|'Impact Map'
let weather:any = { city:'Choose a location', temp:null, feels:null, condition:'Live weather will appear here', humidity:null, wind:null, sunrise:'—', sunset:'—', precip:null, visibility:'—', source:'Waiting for a selected location', aqi:null }
let hourly:{t:string,v:number}[] = []
let days:string[][] = []
const nav: {label:Tab, icon:any}[] = [{label:'Overview',icon:Home},{label:'Activities',icon:Activity},{label:'My Planner',icon:CalendarDays},{label:'What If?',icon:Sparkles},{label:'Impact Map',icon:Map}]

function IconCondition({size=24}:{size?:number}) { return <CloudSun size={size} strokeWidth={1.7} className="text-[#4B99E9]"/> }
function App(){
 const saved = typeof window !== 'undefined' ? localStorage.getItem('winterwise-live-location-v1') : null
 const [coords,setCoords]=useState<{latitude:number;longitude:number;name:string}|null>(saved ? JSON.parse(saved) : null)
 const [tab,setTab]=useState<Tab>('Overview'); const [menu,setMenu]=useState(false); const [locationOpen,setLocationOpen]=useState(!saved); const [dark,setDark]=useState(()=>localStorage.getItem('winterwise-theme')==='dark'); const [healthMode,setHealthMode]=useState(()=>localStorage.getItem('winterwise-health-mode')==='on'); const [healthDemo,setHealthDemo]=useState(false); const [,refresh]=useState(0)
 useEffect(()=>{ document.documentElement.classList.toggle('dark',dark); localStorage.setItem('winterwise-theme',dark?'dark':'light') },[dark])
 useEffect(()=>{localStorage.setItem('winterwise-health-mode',healthMode?'on':'off')},[healthMode])
 useEffect(()=>{if(!coords)return; fetch(`/api/weather/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}`).then(r=>{if(!r.ok)throw new Error();return r.json()}).then(data=>{const c=data.current;weather={city:coords.name,latitude:coords.latitude,longitude:coords.longitude,temp:c.temperature,feels:c.feels_like,condition:c.condition,humidity:c.humidity,wind:c.wind_kph,sunrise:c.sunrise?.slice(11,16)||'—',sunset:c.sunset?.slice(11,16)||'—',precip:data.hourly?.find((x:any)=>!x.is_observed)?.precipitation_probability??null,visibility:`${data.hourly?.find((x:any)=>x.is_observed)?.visibility_km??'—'} km`,source:'Live data · Open-Meteo',aqi:c.air_quality};const start=Math.max(0,data.hourly.findIndex((x:any)=>x.is_observed));hourly=data.hourly.slice(start,start+24).map((x:any,i:number)=>({t:i===0?'Now':x.time.slice(11,16),v:x.temperature}));days=data.daily.map((x:any,i:number)=>[i===0?'Today':new Date(`${x.date}T12:00:00`).toLocaleDateString(undefined,{weekday:'short'}),`${Math.round(x.temperature_min)}°`,`${Math.round(x.temperature_max)}°`,x.condition]);refresh(n=>n+1)}).catch(()=>{weather={...weather,source:'Live provider unavailable — retry later'}})},[coords])
 const selectLocation=(place:{latitude:number;longitude:number;name:string})=>{localStorage.setItem('winterwise-live-location-v1',JSON.stringify(place));setCoords(place);setLocationOpen(false)}
 return <div className={'ww-app '+(dark?'dark':'')}>
  <style>{`
  .ww-app{--ww-glass:rgba(255,255,255,.54);--ww-edge:rgba(255,255,255,.78);min-height:100vh;color:var(--text);background:radial-gradient(ellipse at 12% 4%,rgba(190,205,255,.72),transparent 34%),radial-gradient(ellipse at 88% 14%,rgba(213,243,106,.20),transparent 28%),linear-gradient(135deg,#eceef8 0%,#f8f7fc 48%,#e9edfa 100%);font-family:Manrope, sans-serif}
  .ww-app.dark{--ww-glass:rgba(20,23,46,.72);--ww-edge:rgba(255,255,255,.10);background:radial-gradient(ellipse at 12% 4%,rgba(64,77,150,.28),transparent 34%),radial-gradient(ellipse at 88% 14%,rgba(130,145,75,.10),transparent 28%),linear-gradient(135deg,#0b0d1b,#11132a 55%,#0c1021)}
  .ww-app>div{min-height:100vh;background:transparent!important;color:var(--text)}
  .ww-sidebar{background:var(--ww-glass)!important;border-color:var(--hair)!important;backdrop-filter:blur(28px);-webkit-backdrop-filter:blur(28px);box-shadow:var(--shadow);padding:28px 18px!important}
  .ww-main{min-height:100vh}
  .ww-topbar{height:82px!important;background:var(--ww-glass)!important;border-color:var(--hair)!important;backdrop-filter:blur(26px);-webkit-backdrop-filter:blur(26px);padding-left:clamp(18px,3vw,48px)!important;padding-right:clamp(18px,3vw,48px)!important;box-shadow:0 1px 0 var(--edge) inset}
  .ww-content{max-width:1540px!important;padding:34px clamp(16px,3vw,48px) 100px!important}
  .ww-app .card{background:linear-gradient(145deg,var(--glass-2),var(--glass))!important;border:1px solid var(--edge)!important;border-radius:25px!important;box-shadow:var(--shadow)!important;backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px)}
  .ww-app .nav-item{width:100%;display:flex;align-items:center;gap:13px;padding:12px 14px;border-radius:14px;color:var(--muted);font-size:13px;font-weight:600;transition:all .2s ease}
  .ww-app .nav-item:hover{background:var(--glass-2);color:var(--text);transform:translateX(2px)}
  .ww-app .nav-item.active{background:var(--acid)!important;color:#252a18!important;box-shadow:0 8px 24px rgba(170,205,65,.20)}
  .ww-app .ww-brand-mark{background:var(--solid)!important;color:var(--on-solid)!important;box-shadow:0 8px 24px rgba(90,100,160,.18)}
  .ww-app .ww-mobile-nav{background:var(--ww-glass)!important;border-color:var(--hair)!important;backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px)}
  .ww-app input,.ww-app select,.ww-app textarea{background:var(--glass-2);border-color:var(--hair);color:var(--text)}
  .ww-app button{transition:background .2s ease,border-color .2s ease,transform .2s ease}
  .ww-app button:focus-visible,.ww-app input:focus-visible{outline:2px solid var(--blue);outline-offset:3px}
  .ww-app .serif{font-family:var(--serif);font-weight:400;letter-spacing:-.025em}
  .ww-app .section-title{font-family:var(--serif);font-size:25px;font-weight:400;letter-spacing:-.02em;color:var(--text)}
  .ww-app .metric{align-items:center;padding:10px 4px}
  .ww-app .metric>span{display:grid;place-items:center;width:34px;height:34px;border-radius:12px;background:var(--info-bg);color:var(--info-fg)}
  .ww-app .ww-sidebar .nav-item{margin:4px 0}
  .ww-app .ww-sidebar .ww-prompt{background:var(--glass-2)!important;border:1px solid var(--edge);border-radius:18px}
  @media(max-width:1023px){.ww-app .ww-sidebar{display:none}.ww-app .ww-topbar{height:70px!important}.ww-app .ww-mobile-nav{padding:10px 5px calc(10px + env(safe-area-inset-bottom))!important;box-shadow:0 -10px 35px rgba(60,70,120,.10)}.ww-app .ww-content{padding-top:24px!important}}
  @media(max-width:640px){.ww-app .card{border-radius:19px!important}.ww-app .section-title{font-size:22px}}
  `}</style>
  <div className="ww-app-inner">
   <aside className="ww-sidebar fixed inset-y-0 left-0 hidden w-60 border-r px-4 py-6 lg:block">
    <div className="flex items-center gap-2 px-2"><span className="ww-brand-mark grid h-10 w-10 place-items-center rounded-2xl text-xl">✦</span><span className="serif text-xl font-bold tracking-tight">WinterWise</span></div>
    <div className="mt-10 space-y-1">{nav.map(({label,icon:Icon})=><button key={label} onClick={()=>setTab(label)} className={'nav-item '+(tab===label?'active':'')}><Icon size={18}/>{label}</button>)}</div>
    <div className="ww-prompt absolute bottom-6 left-4 right-4 rounded-2xl p-4"><div className="flex gap-2 text-[#2775CC]"><Sparkles size={17}/><b className="text-sm">Make tomorrow easier</b></div><p className="mt-2 text-xs leading-5 text-slate-500">Personalise your routine for better recommendations.</p><button onClick={()=>setTab('My Planner')} className="mt-3 text-xs font-bold text-[#2775CC]">Set up your routine →</button></div>
   </aside>
   <main className="ww-main lg:ml-60"><header className="ww-topbar flex h-[76px] items-center justify-between border-b px-5 md:px-9"><div className="flex items-center gap-3 lg:hidden"><button onClick={()=>setMenu(!menu)} aria-label="Open navigation"><Menu/></button><span className="serif text-xl font-bold">WinterWise</span></div><div className="hidden lg:block"><p className="text-xs font-semibold uppercase tracking-[.16em] text-slate-400">{new Intl.DateTimeFormat(undefined,{weekday:'long',day:'numeric',month:'long'}).format(new Date())}</p><h1 className="text-lg font-bold">{`Good ${new Date().getHours()<12?'morning':new Date().getHours()<18?'afternoon':'evening'}`}</h1></div><div className="flex items-center gap-2 md:gap-4"><button type="button" onClick={()=>setDark(!dark)} aria-pressed={dark} aria-label={`Switch to ${dark?'light':'dark'} mode`} title={`Switch to ${dark?'light':'dark'} mode`} className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-slate-800">{dark?<Sun size={19}/>:<Moon size={19}/>}</button><button className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Notifications"><Bell size={19}/><i className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-amber"/></button><button onClick={()=>setLocationOpen(true)} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold dark:border-slate-700"><Navigation size={15} className="text-sky"/><span className="hidden max-w-40 truncate sm:inline">{coords?.name||'Choose location'}</span><ChevronDown size={14}/></button><div className="grid h-9 w-9 place-items-center rounded-full bg-[#E5D7C2] text-xs font-bold text-[#775B36]">WW</div></div></header>
    {menu && <div className="fixed inset-x-3 top-20 z-30 rounded-2xl border bg-white p-2 shadow-xl lg:hidden">{nav.map(({label,icon:Icon})=><button key={label} onClick={()=>{setTab(label);setMenu(false)}} className={'nav-item '+(tab===label?'active':'')}><Icon size={18}/>{label}</button>)}</div>}
    <div className="ww-content mx-auto max-w-[1450px] px-4 py-6 pb-24 md:px-9 md:py-8">{tab==='Overview'&&<Overview setTab={setTab}/>} {tab==='Activities'&&<BetterActivities healthMode={healthMode} setHealthMode={setHealthMode} demoMode={healthDemo} setDemoMode={setHealthDemo}/>} {tab==='My Planner'&&<BetterPlanner healthMode={healthMode} demoMode={healthDemo}/>} {tab==='What If?'&&<Simulator/>} {tab==='Impact Map'&&<BetterImpactMap/>}</div>
   </main>
   <nav className="ww-mobile-nav fixed inset-x-0 bottom-0 z-20 flex justify-around border-t py-2 lg:hidden">{nav.map(({label,icon:Icon})=><button key={label} onClick={()=>setTab(label)} className={'flex flex-col items-center gap-1 text-[10px] font-medium '+(tab===label?'text-sky':'text-slate-500')}><Icon size={19}/>{label.replace('My Planner','Planner').replace('Impact Map','Map')}</button>)}</nav>
   {locationOpen&&<LocationModal close={()=>coords&&setLocationOpen(false)} select={selectLocation}/>} 
  </div></div>
}
function Overview({setTab}:{setTab:(x:Tab)=>void}){ return <>
 <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">Your weather, translated into a better day.</p><h2 className="serif mt-1 text-3xl font-bold md:text-4xl">{weather.temp===null?'Select a location to begin':'A gentle day ahead'}</h2></div><span className="rounded-full bg-[#EAF3FF] px-3 py-1.5 text-xs font-semibold text-[#2775CC]">● {weather.source}</span></div>
 <div className="grid gap-5 xl:grid-cols-[1.38fr_.82fr]">
  <section className="card overflow-hidden"><div className="relative bg-ink px-6 py-7 text-white md:px-8"><div className="absolute -right-5 -top-5 h-40 w-40 rounded-full border-[20px] border-[#2C5B8F] opacity-40"/><div className="relative flex justify-between"><div><p className="text-sm text-blue-200">{weather.city} · Live forecast</p><div className="mt-5 flex items-center gap-4"><IconCondition size={55}/><span className="text-6xl font-medium tracking-tighter">{weather.temp ?? '—'}{weather.temp!==null&&'°'}</span><div className="text-sm"><b className="block text-base">{weather.condition}</b><span className="text-blue-200">Feels like {weather.feels ?? '—'}{weather.feels!==null&&'°'}</span></div></div></div><button className="h-fit rounded-lg bg-white/10 p-2"><MoreHorizontal size={18}/></button></div><p className="relative mt-7 max-w-lg text-sm leading-6 text-blue-100">Current conditions are model-based observations. Forecast values are labelled in the timeline.</p></div>
   <div className="grid grid-cols-2 gap-y-5 px-6 py-5 sm:grid-cols-4"><Metric icon={<Droplets/>} label="Humidity" val={weather.humidity===null?'—':`${weather.humidity}%`}/><Metric icon={<Wind/>} label="Wind" val={weather.wind===null?'—':`${weather.wind} km/h`}/><Metric icon={<Umbrella/>} label="Rain chance" val={weather.precip===null?'—':`${weather.precip}%`}/><Metric icon={<Activity/>} label="Air quality" val={weather.aqi||'Unavailable'}/></div></section>
  <section className="card p-5"><div className="flex items-center justify-between"><div><p className="section-title">Today at a glance</p><p className="mt-1 text-xs text-slate-500">Live-forecast cues for a smoother day</p></div><Sparkles className="text-amber" size={22}/></div><div className="mt-5 space-y-3"><Insight icon={<Shirt size={18}/>} color="bg-[#EAF3FF] text-[#2877CF]" title={weather.precip!==null&&weather.precip<35?'Laundry-friendly':'Check drying conditions'} text={weather.precip!==null?`${weather.precip}% forecast rain probability in the next period`:'Waiting for live forecast'}/><Insight icon={<Footprints size={18}/>} color="bg-[#EEF8F2] text-pine" title={weather.temp!==null?'Outdoor conditions':'Activity guidance'} text={weather.temp!==null?`${weather.temp}°C now · wind ${weather.wind??'—'} km/h`:'Choose a location to calculate suitability'}/><Insight icon={<Moon size={18}/>} color="bg-[#F4F0FF] text-[#7551B5]" title="Daylight" text={weather.sunset!=='—'?`Sunset at ${weather.sunset}`:'Sunset unavailable'}/></div></section>
 </div>
 <section className="card mt-5 p-5 md:p-6"><div className="flex items-center justify-between"><div><h3 className="section-title">Today’s temperature</h3><p className="mt-1 text-xs text-slate-500">Observed now · forecast for later hours</p></div><div className="rounded-lg bg-[#EAF3FF] px-3 py-1.5 text-sm font-semibold text-[#2775CC]">{weather.temp===null?'Loading…':`${weather.temp}° now`}</div></div><div className="mt-3 h-44"><ResponsiveContainer width="100%" height="100%"><AreaChart data={hourly} margin={{top:10,right:4,left:-25,bottom:0}}><defs><linearGradient id="temp" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#61A7EE" stopOpacity=".35"/><stop offset="100%" stopColor="#61A7EE" stopOpacity="0"/></linearGradient></defs><Tooltip contentStyle={{borderRadius:12,border:'none'}}/><Area type="monotone" dataKey="v" stroke="#3C91E6" fill="url(#temp)" strokeWidth={3}/></AreaChart></ResponsiveContainer></div><div className="flex justify-between pl-1 text-xs text-slate-400">{hourly.map(h=><span key={h.t}>{h.t}</span>)}</div></section>
 <div className="mt-5 grid gap-5 xl:grid-cols-[1.38fr_.82fr]"><section className="card p-5 md:p-6"><div className="flex items-center justify-between"><h3 className="section-title">7-day outlook</h3><button className="text-sm font-semibold text-[#2775CC]">Full forecast</button></div><div className="mt-4 divide-y divide-slate-100">{days.map((d,i)=><div key={d[0]} className="grid grid-cols-[55px_28px_1fr_70px] items-center gap-2 py-3 text-sm"><b>{d[0]}</b><IconCondition size={20}/><span className="text-slate-500">{d[3]} {i===2&&<span className="ml-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-600">40%</span>}</span><span className="text-right"><span className="text-slate-400">{d[1]}</span> <b>{d[2]}</b></span></div>)}</div></section><section className="card p-5 md:p-6"><div className="flex items-center justify-between"><h3 className="section-title">Plan with confidence</h3><CalendarDays className="text-sky" size={20}/></div><p className="mt-3 text-sm leading-6 text-slate-500">Turn weather into an agenda that respects your routines and commitments.</p><button onClick={()=>setTab('My Planner')} className="mt-5 flex w-full items-center justify-between rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white">Build today’s plan <ArrowRight size={17}/></button><div className="mt-5 flex items-center gap-3 border-t pt-4"><Sunrise className="text-amber" size={19}/><div className="text-xs"><b className="block text-slate-600">Sunrise 06:34 · Sunset 18:09</b><span className="text-slate-400">11h 35m of daylight</span></div></div></section></div>
 </>}
function Metric({icon,label,val}:{icon:any,label:string,val:string}){return <div className="metric flex gap-2"><span className="text-[#4D96DF]">{icon}</span><div><p className="text-[11px] text-slate-400">{label}</p><b className="whitespace-nowrap text-sm">{val}</b></div></div>}
function Insight({icon,color,title,text}:{icon:any,color:string,title:string,text:string}){return <div className="flex items-center gap-3"><span className={'grid h-9 w-9 place-items-center rounded-xl '+color}>{icon}</span><div><b className="block text-sm">{title}</b><span className="text-xs text-slate-500">{text}</span></div></div>}
function BetterActivities(props:any){
 const [activityId,setActivityId]=useState('laundry')
 const [health,setHealth]=useState<any>(null)
 const [familyToast,setFamilyToast]=useState('')
 const ready=weather.temp!==null && weather.humidity!==null && weather.wind!==null

 useEffect(()=>{
  if(!props.healthMode||activityId!=='exercise'||!ready){setHealth(null);return}
  const now=new Date().toTimeString().slice(0,5)
  fetch('/api/health-guard/evaluate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:'local-user',planned_walk_time:now,baseline_walk_time:now,sensitivity_level:'normal',city:weather.city,demo_mode:false})})
   .then(r=>r.ok?r.json():Promise.reject())
   .then(setHealth)
   .catch(()=>setHealth({error:'Health protection could not load. Please try again.'}))
 },[props.healthMode,props.demoMode,activityId,ready,weather.city])

 return <>
  <ActivitiesModule {...props} weather={weather} onActivityChange={setActivityId}/>
  {props.healthMode&&activityId==='exercise'&&<HealthGuardPanel result={health} demoMode={false} toast={familyToast} onNotify={()=>fetch('/api/health-guard/notify-family',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:'local-user',risk_result:health})}).then(r=>r.ok?setFamilyToast('Family alert sent'):setFamilyToast('Family alert could not be sent')).catch(()=>setFamilyToast('Family alert could not be sent'))}/>}
 </>
}

function BetterActivitiesLegacy({healthMode,setHealthMode,demoMode,setDemoMode}:any){
 const [kind,setKind]=useState<'laundry'|'walking'|'cycling'|'commute'>('laundry')
 const [fabric,setFabric]=useState('cotton')
 const [indoor,setIndoor]=useState(false)
 const [result,setResult]=useState<any>(null)
 const [traffic,setTraffic]=useState<any>(null)
 const [loading,setLoading]=useState(false)
 const [simulateTraffic,setSimulateTraffic]=useState(false)
 const [departureTime,setDepartureTime]=useState(localDateTimeValue)
 const [health,setHealth]=useState<any>(null)
 const [familyToast,setFamilyToast]=useState('')
 const ready=weather.temp!==null && weather.humidity!==null && weather.wind!==null

 useEffect(()=>{
  if(!ready){setResult(null);setTraffic(null);return}
  let cancelled=false
  const load=async()=>{
   setLoading(true)
   try{
    let trafficData=null
    let congestionRatio=null
    if(kind==='commute'){
     if(!departureTime){
      trafficData={current_speed_kmph:null,free_flow_speed_kmph:null,congestion_ratio:null,traffic_risk_level:'unavailable',reasons:['Choose a departure time to check traffic.']}
     }else if(simulateTraffic){
      trafficData={current_speed_kmph:15,free_flow_speed_kmph:50,congestion_ratio:0.3,traffic_risk_level:'high',reasons:['Simulated heavy traffic for demo purposes.']}
     }else{
      const trafficResponse=await fetch('/api/traffic/flow',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat:weather.latitude,lon:weather.longitude,radius_km:10,departure_time:new Date(departureTime).toISOString()})})
      if(!trafficResponse.ok)throw new Error('Traffic request failed')
      trafficData=await trafficResponse.json()
     }
     congestionRatio=trafficData?.congestion_ratio
    }
    const activityResponse=await fetch('/api/activities/evaluate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({activity:kind,indoor,fabric,congestion_ratio:congestionRatio,weather:{temperature:weather.temp,humidity:weather.humidity,wind_kph:weather.wind,precipitation_probability:weather.precip??0,condition:weather.condition}})})
    if(!activityResponse.ok)throw new Error('Activity request failed')
    const activityResult=await activityResponse.json()
    if(!cancelled){setTraffic(trafficData);setResult({...activityResult,traffic:trafficData})}
   }catch{
    if(!cancelled)setResult({error:'We could not calculate this right now. Check that the WinterWise backend is running.'})
   }finally{
    if(!cancelled)setLoading(false)
   }
  }
  void load()
  return ()=>{cancelled=true}
 },[kind,fabric,indoor,ready,weather.temp,weather.humidity,weather.wind,weather.precip,weather.condition,weather.latitude,weather.longitude,departureTime,simulateTraffic])

 useEffect(()=>{if(!healthMode||kind!=='walking'||!ready){setHealth(null);return};fetch('/api/health-guard/evaluate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:'local-user',planned_walk_time:new Date().toTimeString().slice(0,5),baseline_walk_time:new Date().toTimeString().slice(0,5),sensitivity_level:'normal',city:weather.city,demo_mode:demoMode})}).then(r=>r.ok?r.json():Promise.reject()).then(setHealth).catch(()=>setHealth({error:'Health protection could not load. Please try again.'}))},[healthMode,demoMode,kind,ready,weather.city])

 const labels:any={
  laundry:{label:'Laundry',icon:<Shirt size={19}/>,intro:'Know whether to hang it out, bring it in, or give it more time.'},
  walking:{label:'Walking',icon:<Footprints size={19}/>,intro:'A plain-language check before you head out.'},
  cycling:{label:'Cycling',icon:<Bike size={19}/>,intro:'A quick comfort and caution check for your ride.'},
  commute:{label:'Commute',icon:<Navigation size={19}/>,intro:'Weather conditions and live traffic for your trip.'}
 }
 const active=labels[kind]
 const score=result?.score??0
 const scoreStyle=score>=80?'bg-gradient-to-br from-[#EAF7F0] to-[#F7FCF9] text-[#207451] ring-1 ring-[#B9E6D0]':score>=55?'bg-gradient-to-br from-[#FFF6E7] to-[#FFFDF7] text-[#A76611] ring-1 ring-[#F0DCB4]':'bg-gradient-to-br from-[#FFF0F0] to-[#FFFAFA] text-[#C75252] ring-1 ring-[#F3C9C9]'
 const trafficBadge=traffic?.traffic_risk_level==='high'?'bg-[#FFF0F0] text-[#C75252] ring-1 ring-[#F3C9C9]':traffic?.traffic_risk_level==='moderate'?'bg-[#FFF6E7] text-[#A76611] ring-1 ring-[#F0DCB4]':traffic?.traffic_risk_level==='low'?'bg-[#EAF7F0] text-[#207451] ring-1 ring-[#B9E6D0]':'bg-slate-100 text-slate-600 ring-1 ring-slate-200'

 return <>
  <PageTitle eyebrow="ACTIVITY INTELLIGENCE" title="Decide what to do, with less guessing" text="Start with one real task. WinterWise explains the answer in everyday language and shows exactly what weather factors it used."/>

  {/* Health protection strip — glass-like, soft halo */}
  <section className="relative mb-5 overflow-hidden rounded-3xl border border-[#DCEAF8] bg-gradient-to-br from-[#F6FAFF] via-white to-[#F3F9FF] p-5 shadow-[0_1px_0_rgba(255,255,255,0.8)_inset,0_8px_24px_-12px_rgba(39,117,204,0.15)]">
   <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#DCEEFF]/50 blur-3xl"/>
   <div className="relative flex flex-wrap items-center justify-between gap-4">
    <div>
     <div className="flex items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#EAF3FF] text-[#2775CC] ring-1 ring-[#D3E6FB]"><Activity size={17}/></span>
      <b className="text-sm tracking-tight">Cold Wave Health Protection Mode</b>
     </div>
     <p className="mt-1 max-w-md text-xs leading-5 text-slate-500">An extra cardiovascular-risk check for planned walks in cold, polluted conditions.</p>
    </div>
    <label className="flex cursor-pointer items-center gap-2 rounded-full bg-white/70 px-3 py-1.5 text-sm font-bold ring-1 ring-slate-200/70 transition hover:ring-[#9CC6EE]">
     <input checked={healthMode} onChange={e=>setHealthMode(e.target.checked)} type="checkbox" className="h-4 w-4 accent-[#2775CC]"/>
     {healthMode?'On':'Off'}
    </label>
   </div>
   {healthMode&&<label className="relative mt-3 flex cursor-pointer items-center gap-2 rounded-2xl bg-[#FFF6E7]/80 px-3 py-2 text-xs text-[#765018] ring-1 ring-[#F0DCB4]/70">
    <input checked={demoMode} onChange={e=>setDemoMode(e.target.checked)} type="checkbox" className="accent-[#A76611]"/>
    Demo Mode: simulate a cold wave (−2°C, AQI 380) for a visible high-risk walkthrough.
   </label>}
  </section>

  {!ready?<section className="card overflow-hidden border-[#DCEAF8] bg-gradient-to-br from-[#F6FAFF] to-white p-7">
   <div className="flex items-start gap-4">
    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-[#3D8BDB] shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_6px_16px_-8px_rgba(39,117,204,0.25)] ring-1 ring-[#DCEAF8]"><Navigation/></span>
    <div>
     <h3 className="section-title">Choose your location first</h3>
     <p className="mt-1 max-w-xl text-sm leading-6 text-slate-600">Activities become useful only after we have live local conditions. Open the location control in the top-right, then select your town or use your current location.</p>
    </div>
   </div>
  </section>:<>

   {/* Activity picker — hover lift, soft ring on active */}
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {(Object.keys(labels) as (keyof typeof labels)[]).map(key=><button key={key} onClick={()=>setKind(key)}
     className={'group rounded-3xl border p-4 text-left transition duration-200 '+(kind===key
      ?'border-[#9CC6EE] bg-gradient-to-br from-[#F3F9FF] to-white shadow-[0_8px_24px_-16px_rgba(39,117,204,0.45)]'
      :'border-slate-200 bg-white hover:border-slate-300 hover:shadow-[0_8px_24px_-20px_rgba(15,23,42,0.2)]')}>
     <span className={'grid h-10 w-10 place-items-center rounded-xl transition '+(kind===key?'bg-[#DCEEFF] text-[#2775CC] ring-1 ring-[#B9D8F5]':'bg-slate-100 text-slate-600 group-hover:bg-slate-200/70')}>{labels[key].icon}</span>
     <b className="mt-3 block text-sm text-ink">{labels[key].label}</b>
     <span className="mt-1 block text-xs text-slate-500">Check it now</span>
    </button>)}
   </div>

   <section className="relative mt-5 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_20px_50px_-30px_rgba(15,23,42,0.25)]">
    <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-[#F3F9FF] to-transparent opacity-70"/>
    <div className="relative grid xl:grid-cols-[.95fr_1.05fr]">
     <div className="border-b border-slate-100 p-6 md:p-8 xl:border-b-0 xl:border-r">
      <p className="text-xs font-bold tracking-[.14em] text-[#3D8BDB]">YOUR CHECK</p>
      <div className="mt-3 flex items-center gap-3">
       <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#EAF3FF] text-[#2775CC] ring-1 ring-[#D3E6FB]">{active.icon}</span>
       <div>
        <h3 className="text-xl font-bold tracking-tight">{active.label}</h3>
        <p className="mt-1 text-sm text-slate-500">{active.intro}</p>
       </div>
      </div>

      {kind==='laundry'&&<div className="mt-7">
       <label className="text-sm font-bold text-ink">What are you drying?</label>
       <div className="mt-3 flex flex-wrap gap-2">
        {['cotton','synthetic','wool','denim','mixed'].map(x=><button onClick={()=>setFabric(x)} key={x}
         className={'rounded-full border px-3.5 py-1.5 text-xs font-bold capitalize transition '+(fabric===x
          ?'border-[#9CC6EE] bg-[#EAF3FF] text-[#2775CC] shadow-[0_4px_12px_-8px_rgba(39,117,204,0.5)]'
          :'border-slate-200 text-slate-600 hover:bg-slate-50')}>{x}</button>)}
       </div>
       <label className="mt-5 flex cursor-pointer items-center justify-between rounded-2xl border border-slate-200 p-3.5 text-sm transition hover:border-slate-300">
        <span><b className="block">Drying indoors</b><small className="text-slate-500">Accounts for slower airflow</small></span>
        <input checked={indoor} onChange={e=>setIndoor(e.target.checked)} type="checkbox" className="h-4 w-4 accent-[#2775CC]"/>
       </label>
      </div>}

      {kind==='commute'&&<div className="mt-7 space-y-3 rounded-2xl bg-[#FFF6E7]/70 p-4 text-sm leading-6 text-[#765018] ring-1 ring-[#F0DCB4]/60">
       <b className="block">Traffic flow is live and location-based.</b>
       <label className="block text-xs font-bold">Planned departure time
        <input type="datetime-local" value={departureTime} onChange={e=>setDepartureTime(e.target.value)} className="mt-1 block w-full rounded-xl border border-[#E6D5B6] bg-white px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-[#F0DCB4]"/>
       </label>
       <p className="text-xs">TomTom traffic is queried only for departures within the next two hours.</p>
       <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-white/70 px-3 py-2 text-sm font-bold transition hover:bg-white">
        <input checked={simulateTraffic} onChange={e=>setSimulateTraffic(e.target.checked)} type="checkbox" className="h-4 w-4 accent-[#2775CC]"/>
        Simulate Traffic
       </label>
      </div>}

      {/* Live local inputs — quieter chip grid */}
      <div className="mt-7 rounded-2xl bg-gradient-to-br from-slate-50 to-white p-4 ring-1 ring-slate-100">
       <p className="text-xs font-bold uppercase tracking-[.12em] text-slate-400">Live local inputs</p>
       <div className="mt-3 grid grid-cols-2 gap-y-3 text-sm">
        <span className="text-slate-500">Temperature <b className="ml-1 text-ink">{weather.temp}°C</b></span>
        <span className="text-slate-500">Humidity <b className="ml-1 text-ink">{weather.humidity}%</b></span>
        <span className="text-slate-500">Wind <b className="ml-1 text-ink">{weather.wind} km/h</b></span>
        <span className="text-slate-500">Rain chance <b className="ml-1 text-ink">{weather.precip??'—'}%</b></span>
       </div>
      </div>
     </div>

     <div className="relative p-6 md:p-8">
      <p className="text-xs font-bold tracking-[.14em] text-[#3D8BDB]">RECOMMENDATION</p>
      {loading?<div className="mt-6 animate-pulse"><div className="h-7 w-40 rounded bg-slate-100"/><div className="mt-4 h-20 rounded-2xl bg-slate-100"/></div>
      :result?.error?<div className="mt-5 rounded-2xl bg-[#FFF0F0] p-4 text-sm text-[#A64343] ring-1 ring-[#F3C9C9]">{result.error}</div>
      :<>
       <div className="mt-4 flex items-center justify-between gap-3">
        <div>
         <h3 className="text-2xl font-bold tracking-tight text-ink">{result?.suitability||'Calculating…'}</h3>
         <p className="mt-1 text-sm text-slate-500">Based on live local conditions, not generic advice.</p>
        </div>
        <div className={'grid h-16 w-16 place-items-center rounded-2xl text-center shadow-[0_1px_0_rgba(255,255,255,0.8)_inset,0_8px_18px_-12px_rgba(15,23,42,0.25)] '+scoreStyle}>
         <b className="text-xl">{result?.score??'—'}</b>
         <span className="-mt-2 text-[10px] font-bold">/100</span>
        </div>
       </div>

       {kind==='commute'&&traffic&&<div className="mt-5 rounded-2xl border border-[#DCEAF8] bg-[#F6FAFF]/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
         <b className="text-sm">{traffic.current_speed_kmph===null?'Traffic: Unavailable':`Traffic: ${traffic.current_speed_kmph} km/h (free flow ${traffic.free_flow_speed_kmph} km/h)`}</b>
         <span className={'rounded-full px-2.5 py-1 text-xs font-bold capitalize '+trafficBadge}>{traffic.traffic_risk_level==='unavailable'?'Unavailable':`${traffic.traffic_risk_level} congestion`}</span>
        </div>
        {traffic.reasons?.map((reason:string,i:number)=><p key={i} className="mt-2 text-xs text-slate-500">{reason}</p>)}
       </div>}

       {kind==='laundry'&&result?.estimated_duration_hours&&<div className="mt-5 rounded-2xl border border-[#DCEAF8] bg-gradient-to-br from-[#F6FAFF] to-white p-4">
        <span className="text-xs font-bold uppercase tracking-[.12em] text-[#2775CC]">Estimated time</span>
        <b className="mt-1 block text-2xl">{result.estimated_duration_range_hours?.min}–{result.estimated_duration_range_hours?.max} hours</b>
        <p className="mt-1 text-xs text-slate-500">Range, not a promise — thicker loads and poor airflow can take longer.</p>
       </div>}

       <div className="mt-6">
        <h4 className="text-sm font-bold">Why we’re saying this</h4>
        <ul className="mt-3 space-y-2.5">
         {result?.reasons?.map((reason:string,i:number)=><li key={i} className="flex gap-2.5 text-sm leading-5 text-slate-600"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#4B96DF]"/>{reason}</li>)}
        </ul>
       </div>

       <div className="mt-6 rounded-2xl bg-slate-50/80 p-3.5 text-xs leading-5 text-slate-500 ring-1 ring-slate-100">
        <b className="text-ink">Confidence: {result?.confidence||'—'}.</b> This check uses weather and, for nearby commutes, live traffic; it cannot measure road closures or your exact route.
       </div>
      </>}
     </div>
    </div>
   </section>

   {healthMode&&kind==='walking'&&<HealthGuardPanel result={health} demoMode={demoMode} toast={familyToast} onNotify={()=>fetch('/api/health-guard/notify-family',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:'local-user',risk_result:health})}).then(r=>r.ok?setFamilyToast('Family alert sent'):setFamilyToast('Family alert could not be sent')).catch(()=>setFamilyToast('Family alert could not be sent'))}/>}
  </>}
 </>
}

function localDateTimeValue(){
 const now=new Date()
 now.setSeconds(0,0)
 return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
function PageTitle({eyebrow,title,text}:{eyebrow:string,title:string,text:string}){return <div className="mb-7"><p className="text-xs font-bold tracking-[.14em] text-[#3D8BDB]">{eyebrow}</p><h2 className="serif mt-2 text-3xl font-bold md:text-4xl">{title}</h2><p className="mt-2 text-sm text-slate-500">{text}</p></div>}
function ActivityCard({icon,title,status,tone,body,factors}:{icon:any,title:string,status:string,tone:string,body:string,factors:string[]}){
 return <div className="group card overflow-hidden p-5 transition duration-200 hover:shadow-[0_20px_40px_-28px_rgba(15,23,42,0.35)]">
  <div className="flex justify-between">
   <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-slate-100 to-white text-ink ring-1 ring-slate-200/70">{icon}</span>
   <span className={'rounded-full px-2.5 py-1 text-xs font-bold ring-1 '+tone}>{status}</span>
  </div>
  <h3 className="mt-5 text-lg font-bold tracking-tight">{title}</h3>
  <p className="mt-1 text-sm leading-6 text-slate-500">{body}</p>
  <div className="mt-5 flex flex-wrap gap-2">
   {factors.map(x=><span key={x} className="rounded-lg bg-slate-100/80 px-2 py-1 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200/60">{x}</span>)}
  </div>
  <button className="mt-5 text-sm font-bold text-[#2775CC] transition group-hover:translate-x-0.5">See details →</button>
 </div>
}
function Window({time,score,detail,active=false}:{time:string,score:string,detail:string,active?:boolean}){return <div className={'rounded-xl border p-4 '+(active?'border-[#7BB6EE] bg-[#F3F9FF]':'border-slate-200')}><b className="text-sm">{time}</b><span className={'mt-3 block text-xs font-bold '+(active?'text-[#2775CC]':'text-slate-500')}>{score}</span><span className="mt-1 block text-xs text-slate-500">{detail}</span></div>}
function Planner(){const [accepted,setAccepted]=useState(false); return <><PageTitle eyebrow="MY PLANNER" title="A day shaped around you" text="Fixed commitments stay fixed. We optimise the flexible moments around them."/><div className="grid gap-5 xl:grid-cols-[1.4fr_.6fr]"><section className="card overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 p-5"><div><h3 className="section-title">Tuesday’s timeline</h3><p className="mt-1 text-xs text-slate-500">Generated from your routine and forecast</p></div><button className="rounded-lg border px-3 py-2 text-xs font-bold">Edit routine</button></div><div className="relative p-5">{[['7:00','Morning walk','Flexible','20 min','bg-[#EAF3FF]'],['8:30','Commute to work','Fixed','45 min','bg-[#FFF6E7]'],['12:45','Lunch walk','Flexible','25 min','bg-[#EEF8F2]'],['5:30','Laundry outdoors','Flexible','3–5 hrs','bg-[#F4F0FF]'],['6:30','Commute home','Fixed','45 min','bg-[#FFF6E7]']].map(([time,name,type,duration,color],i)=><div key={name} className="grid grid-cols-[55px_1fr] gap-3 pb-4"><span className="pt-3 text-xs font-semibold text-slate-400">{time}</span><div className={'rounded-xl p-3 '+color}><div className="flex justify-between"><b className="text-sm">{name}</b><span className="text-[11px] text-slate-500">{duration}</span></div><span className="mt-1 inline-block rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">{type}</span>{i===3&&<p className="mt-1 text-xs text-slate-500">Best before evening humidity rises</p>}</div></div>)}</div></section><aside className="space-y-5"><div className="card p-5"><div className="flex items-center gap-2"><Sparkles className="text-amber" size={19}/><h3 className="section-title">One suggestion</h3></div><h4 className="mt-4 font-bold">Move laundry to 5:30 PM</h4><p className="mt-2 text-sm leading-6 text-slate-500">It begins in the driest remaining window and avoids a small rain chance tomorrow morning.</p><div className="mt-4 flex gap-2"><button onClick={()=>setAccepted(true)} className="rounded-lg bg-ink px-3 py-2 text-xs font-bold text-white">{accepted?'Accepted':'Accept suggestion'}</button><button className="rounded-lg border px-3 py-2 text-xs font-bold">Change</button></div></div><div className="card p-5"><h3 className="section-title">Routine preferences</h3><div className="mt-4 space-y-3 text-sm"><Pref label="Wake up" value="6:30 AM"/><Pref label="Work hours" value="9 AM – 5:30 PM"/><Pref label="Exercise" value="Walk, 20 minutes"/><Pref label="Laundry" value="Twice weekly"/></div><button className="mt-5 w-full rounded-xl border border-slate-200 py-2.5 text-sm font-bold text-[#2775CC]">Manage preferences</button></div></aside></div></>}
function Pref({label,value}:{label:string,value:string}){return <div className="flex justify-between border-b border-slate-100 pb-2"><span className="text-slate-500">{label}</span><b className="text-xs">{value}</b></div>}
function Simulator(){const [q,setQ]=useState(''); const [result,setResult]=useState<any>(null); const run=(text:string)=>{if(weather.temp===null){setResult({error:'Select a location first so the simulator can use your live conditions.'});return}setQ(text);fetch('/api/simulator/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:text,base_weather:{temperature:weather.temp,humidity:weather.humidity,wind_kph:weather.wind,precipitation_probability:weather.precip??0,condition:weather.condition}})}).then(r=>r.ok?r.json():Promise.reject()).then(setResult).catch(()=>setResult({error:'The simulator is unavailable. Ensure the backend is running.'}))};return <><PageTitle eyebrow="WHAT IF?" title="Explore a different forecast" text="Every result below is hypothetical and never changes your actual weather forecast."/><div className="grid gap-5 xl:grid-cols-[.7fr_1.3fr]"><section className="card p-5"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#F4F0FF] text-[#7551B5]"><Sparkles/></span><div><h3 className="section-title">Try a scenario</h3><p className="text-xs text-slate-500">We’ll recalculate activities and your plan.</p></div></div><div className="mt-5 space-y-2">{["What if tomorrow is 5° colder?","What if rain starts at 4 PM?","What if I exercise at 7 AM?"].map(x=><button onClick={()=>run(x)} key={x} className="w-full rounded-xl border border-slate-200 p-3 text-left text-sm text-slate-600 hover:border-[#7BB6EE]">{x}</button>)}</div><div className="mt-5 rounded-xl bg-[#FFF6E7] p-3 text-xs leading-5 text-[#8B631B]"><b>Hypothetical mode.</b> Changes apply only to this simulation.</div></section><section className="card flex min-h-[420px] flex-col"><div className="border-b p-5"><h3 className="section-title">Scenario conversation</h3><p className="mt-1 text-xs text-slate-500">Ask about weather or schedule changes.</p></div><div className="flex-1 space-y-4 p-5">{!result?<div className="grid h-full place-items-center text-center"><div><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400"><Sparkles/></span><p className="mt-3 text-sm font-semibold">What would you like to test?</p><p className="mt-1 text-xs text-slate-500">Start with a weather or routine change.</p></div></div>:<><div className="ml-auto max-w-sm rounded-2xl rounded-tr-sm bg-ink p-3 text-sm text-white">{q}</div><div className="max-w-xl rounded-2xl rounded-tl-sm bg-[#EFF6FF] p-4 text-sm leading-6 text-slate-700"><b className="block text-[#2775CC]">Hypothetical impact</b>{result.error||result.assistant_reply||result.explanation}<div className="mt-3 grid grid-cols-2 gap-2"><div className="rounded-lg bg-white p-2 text-xs"><span className="text-slate-400">Temperature change</span><b className="block">{result.changed_forecast?.temperature}°C</b></div><div className="rounded-lg bg-white p-2 text-xs"><span className="text-slate-400">Laundry suitability</span><b className="block">{result.affected_activities?.[0]?.suitability||'—'}</b></div></div></div></>}</div><form onSubmit={e=>{e.preventDefault();if(q.trim())run(q)}} className="flex gap-2 border-t p-4"><input value={q} onChange={e=>setQ(e.target.value)} placeholder="e.g. What if humidity reaches 85%?" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-sky"/><button className="rounded-xl bg-ink px-4 text-white"><ArrowRight size={18}/></button></form></section></div></>}
function ImpactMap(){const [layer,setLayer]=useState('Temperature');const [areas,setAreas]=useState<any[]>([]);const [note,setNote]=useState('Select a location to load nearby forecast grid points.');useEffect(()=>{if(!weather.latitude)return;fetch(`/api/weather/nearby?latitude=${weather.latitude}&longitude=${weather.longitude}`).then(r=>r.ok?r.json():Promise.reject()).then(x=>{setAreas(x.areas);setNote(x.resolution)}).catch(()=>setNote('Nearby forecast grid is temporarily unavailable.'))},[]);const value=(x:any)=>layer==='Temperature'?`${x.temperature}°`:layer==='Rain chance'?`${x.rain_probability??'—'}%`:layer==='Visibility'?`${x.visibility_km??'—'} km`:`${x.wind_kph??'—'} km/h`;const positions=['left-[27%] top-[20%]','right-[18%] top-[36%]','bottom-[16%] right-[31%]','bottom-[28%] left-[18%]','left-[46%] top-[12%]','right-[8%] bottom-[30%]','left-[7%] top-[47%]','right-[42%] top-[55%]'];return <><PageTitle eyebrow="REGIONAL IMPACT MAP" title={`Weather around ${weather.city}`} text="Live nearby forecast-grid values. They are not street-level measurements."/><section className="card overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><div className="flex flex-wrap gap-2">{['Temperature','Rain chance','Visibility','Wind'].map(x=><button key={x} onClick={()=>setLayer(x)} className={'rounded-lg px-3 py-2 text-xs font-bold '+(layer===x?'bg-ink text-white':'bg-slate-100 text-slate-600')}>{x}</button>)}</div><button onClick={()=>window.location.reload()} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold"><LocateFixed size={15}/> Refresh</button></div><div className="relative grid min-h-[420px] place-items-center overflow-hidden bg-[#DDEAF0]" style={{backgroundImage:'radial-gradient(#bed4c5 1px, transparent 1px), linear-gradient(135deg,#dce9ef,#c5ddcc)',backgroundSize:'17px 17px,auto'}}><div className="absolute inset-0 opacity-25" style={{backgroundImage:'linear-gradient(32deg,transparent 47%,#fff 48%,#fff 52%,transparent 53%),linear-gradient(-20deg,transparent 45%,#6d9fba 46%,#6d9fba 48%,transparent 49%)',backgroundSize:'170px 170px'}}/><div className="relative z-10 grid h-16 w-16 place-items-center rounded-full border-4 border-white bg-[#2E88DF] text-center text-xs font-bold text-white shadow-lg">{weather.city.split(',')[0]}<br/><span className="text-lg">{weather.temp??'—'}°</span></div>{areas.map((area,i)=><div key={area.name} className={'absolute z-10 rounded-lg bg-white px-2 py-1 text-xs font-bold shadow '+positions[i]}>{area.name} <span className="text-sky">{value(area)}</span></div>)}<div className="absolute bottom-4 left-4 z-10 rounded-xl bg-white p-3 shadow"><b className="block text-xs">{layer}</b><span className="mt-1 block text-[10px] text-slate-500">Live forecast grid</span></div></div></section><p className="mt-3 text-xs text-slate-500">Resolution: {note}. Official weather alerts and live traffic are unavailable until a provider is configured.</p></>}
function BetterImpactMap(){
 const [layer,setLayer]=useState('Temperature'); const [areas,setAreas]=useState<any[]>([]); const [note,setNote]=useState('Choose a location to load nearby live conditions.'); const [selected,setSelected]=useState<any>(null)
 useEffect(()=>{ if(!weather.latitude)return; setNote('Loading nearby forecast grid…'); fetch(`/api/weather/nearby?latitude=${weather.latitude}&longitude=${weather.longitude}`).then(r=>r.ok?r.json():Promise.reject()).then(x=>{setAreas(x.areas);setNote(x.resolution)}).catch(()=>setNote('Nearby forecast grid is temporarily unavailable.')) },[weather.latitude])
 const value=(area:any)=>layer==='Temperature'?`${area.temperature}°C`:layer==='Rain chance'?`${area.rain_probability??'—'}%`:layer==='Visibility'?`${area.visibility_km??'—'} km`:`${area.wind_kph??'—'} km/h`
 const color=(area:any)=>{const n=layer==='Temperature'?area.temperature:layer==='Rain chance'?area.rain_probability:layer==='Visibility'?area.visibility_km:area.wind_kph; if(n==null)return '#94A3B8'; if(layer==='Temperature')return n>=30?'#EF7B57':n>=22?'#F0B44A':'#4F9FE7'; if(layer==='Rain chance')return n>=60?'#4363B9':n>=30?'#5FA3E5':'#75C2D1'; if(layer==='Visibility')return n<3?'#735FB4':n<7?'#6D9CCE':'#5CBF9E'; return n>25?'#DD7661':n>15?'#E9B64A':'#5299DB'}
 const center:[number,number]=[weather.latitude||20,weather.longitude||0]
 return <><PageTitle eyebrow="REGIONAL IMPACT MAP" title={`Weather around ${weather.city}`} text="Explore live forecast-grid conditions around your selected location."/>
  <section className="card overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white p-4"><div className="flex flex-wrap gap-2">{['Temperature','Rain chance','Visibility','Wind'].map(x=><button key={x} onClick={()=>setLayer(x)} className={'rounded-lg px-3 py-2 text-xs font-bold transition '+(layer===x?'bg-ink text-white shadow-sm':'bg-slate-100 text-slate-600 hover:bg-slate-200')}>{x}</button>)}</div><button onClick={()=>{setAreas([]);setSelected(null);setNote('Refreshing nearby forecast grid…');fetch(`/api/weather/nearby?latitude=${weather.latitude}&longitude=${weather.longitude}`).then(r=>r.json()).then(x=>{setAreas(x.areas);setNote(x.resolution)})}} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold hover:bg-slate-50"><LocateFixed size={15}/> Refresh</button></div>
  <div className="relative h-[510px] bg-slate-100"><MapContainer key={`${center[0]}-${center[1]}`} center={center} zoom={11} scrollWheelZoom className="h-full w-full" zoomControl={false}><TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><CircleMarker center={center} radius={13} pathOptions={{color:'#fff',weight:4,fillColor:'#176DC1',fillOpacity:1}}><MapTooltip direction="top" offset={[0,-12]} permanent><b>Your location</b></MapTooltip><Popup><b>{weather.city}</b><br/>{weather.temp??'—'}°C · {weather.condition}</Popup></CircleMarker>{areas.map(area=><CircleMarker key={`${area.latitude}-${area.longitude}`} center={[area.latitude,area.longitude]} radius={selected===area?14:10} pathOptions={{color:'#fff',weight:3,fillColor:color(area),fillOpacity:.92}} eventHandlers={{click:()=>setSelected(area)}}><MapTooltip direction="top" offset={[0,-10]}>{area.name}: <b>{value(area)}</b></MapTooltip><Popup><div className="min-w-36"><b>{area.name}</b><p className="my-1 text-sm">{area.condition}</p><div className="text-xs">Temperature: {area.temperature}°C<br/>Rain chance: {area.rain_probability??'—'}%<br/>Visibility: {area.visibility_km??'—'} km<br/>Wind: {area.wind_kph??'—'} km/h</div></div></Popup></CircleMarker>)}</MapContainer><div className="absolute bottom-5 left-5 z-[500] rounded-xl border border-white/80 bg-white/95 p-3 shadow-lg backdrop-blur"><b className="block text-xs text-ink">{layer}</b><div className="mt-2 h-2 w-36 rounded-full bg-gradient-to-r from-[#4F9FE7] via-[#F0B44A] to-[#EF7B57]"/><div className="mt-1 flex justify-between text-[10px] text-slate-500"><span>Lower</span><span>Higher</span></div></div>{selected&&<div className="absolute right-5 top-5 z-[500] max-w-[210px] rounded-xl border border-white/80 bg-white/95 p-3 shadow-lg backdrop-blur"><div className="flex items-start justify-between gap-3"><div><b className="text-sm">{selected.name}</b><p className="mt-1 text-xs text-slate-500">{selected.condition}</p></div><button onClick={()=>setSelected(null)} className="text-slate-400"><X size={15}/></button></div><p className="mt-3 text-lg font-bold text-ink">{value(selected)}</p><p className="text-[11px] text-slate-500">Live forecast-grid value</p></div>}</div></section><p className="mt-3 text-xs text-slate-500">Resolution: {note}. Basemap © OpenStreetMap contributors; weather points represent nearby forecast-grid estimates, not street-level observations.</p></>}
function LocationModal({close,select}:{close:()=>void;select:(x:{latitude:number;longitude:number;name:string})=>void}){const [city,setCity]=useState('');const [results,setResults]=useState<any[]>([]);const [error,setError]=useState('');const [locating,setLocating]=useState(false);useEffect(()=>{if(city.trim().length<2){setResults([]);return}const t=setTimeout(()=>fetch(`/api/weather/geocode?query=${encodeURIComponent(city)}`).then(r=>r.ok?r.json():Promise.reject()).then(x=>setResults(x.results)).catch(()=>setError('City search is temporarily unavailable.')).finally(()=>{}),250);return()=>clearTimeout(t)},[city]);const useCurrent=()=>{setLocating(true);navigator.geolocation?.getCurrentPosition(p=>select({latitude:p.coords.latitude,longitude:p.coords.longitude,name:'Current location'}),()=>{setError('Location permission was denied. Search for a city instead.');setLocating(false)},{enableHighAccuracy:true,timeout:10000})};return <div className="fixed inset-0 z-50 grid place-items-center bg-[#11213A99] p-4"><div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><div className="flex justify-between"><div><p className="text-xs font-bold tracking-[.14em] text-sky">YOUR LOCATION</p><h2 className="serif mt-1 text-2xl font-bold">Where are you?</h2></div><button onClick={close} aria-label="Close"><X/></button></div><p className="mt-2 text-sm text-slate-500">Choose a city to personalise your live forecast. Location permission is only requested if you choose it.</p><button onClick={useCurrent} disabled={locating} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-ink p-3 text-sm font-bold text-white disabled:opacity-60"><LocateFixed size={17}/>{locating?'Finding your location…':'Use my current location'}</button><div className="my-5 flex items-center gap-3 text-xs text-slate-400 before:h-px before:flex-1 before:bg-slate-200 after:h-px after:flex-1 after:bg-slate-200">OR</div><input autoFocus value={city} onChange={e=>{setCity(e.target.value);setError('')}} placeholder="Search city or town" className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-sky"/>{results.map(r=><button onClick={()=>select({latitude:r.latitude,longitude:r.longitude,name:[r.name,r.admin1,r.country].filter(Boolean).join(', ')})} key={r.id??`${r.latitude}${r.longitude}`} className="mt-2 flex w-full items-center justify-between rounded-xl bg-slate-50 p-3 text-left text-sm hover:bg-[#EAF3FF]"><span><b>{r.name}</b><small className="ml-2 text-slate-400">{[r.admin1,r.country].filter(Boolean).join(', ')}</small></span><ArrowRight size={16}/></button>)}{error&&<p className="mt-3 text-xs text-red-600">{error}</p>}<p className="mt-4 text-xs text-slate-400">Powered by Open‑Meteo geocoding. You can change this at any time.</p></div></div>}
function HealthGuardPanel({result,demoMode,toast,onNotify}:any){
 if(!result)return <div className="mt-5 rounded-xl border border-[#C9DDF1] bg-[#F6FAFF] p-4 text-sm text-slate-600">Checking the cold-wave health guard for this walk…</div>
 if(result.error)return <div className="mt-5 rounded-xl bg-[#FFF0F0] p-4 text-sm text-[#A64343]">{result.error}</div>
 const tone:any={low:'bg-[#EAF7F0] text-[#207451] border-[#BFE5CF]',moderate:'bg-[#FFF6E7] text-[#A76611] border-[#F2D5A1]',high:'bg-[#FFF0F0] text-[#B74444] border-[#F1BFC0]',critical:'bg-[#F5EFFF] text-[#6B3EAA] border-[#D8C5F2]'}
 return <section className={'mt-5 rounded-2xl border p-5 '+tone[result.risk_level]}><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold tracking-[.14em]">COLD WAVE HEALTH PROTECTION</p><h3 className="mt-1 text-xl font-bold capitalize">{result.risk_level} risk · {result.risk_score}/100</h3>{demoMode&&<span className="mt-2 inline-block rounded bg-white/70 px-2 py-1 text-[10px] font-bold">SIMULATED COLD-WAVE DATA</span>}</div>{result.recommended_delay_minutes>0&&<span className="rounded-full bg-white/80 px-3 py-1.5 text-xs font-bold">Delay {result.recommended_delay_minutes} min</span>}</div><h4 className="mt-4 text-sm font-bold">Why</h4><ul className="mt-2 space-y-2">{result.reasons?.map((reason:string,i:number)=><li key={i} className="flex gap-2 text-sm leading-5"><span>•</span>{reason}</li>)}</ul>{result.alternative_window&&<p className="mt-4 rounded-xl bg-white/70 p-3 text-sm"><b>Lower-risk alternative: </b>{result.alternative_window.start}–{result.alternative_window.end}</p>}{['high','critical'].includes(result.risk_level)&&<button onClick={onNotify} className="mt-4 rounded-xl bg-ink px-4 py-2.5 text-sm font-bold text-white">Notify Family</button>}{toast&&<span className="ml-3 text-sm font-bold">{toast}</span>}<p className="mt-4 text-xs opacity-80">This is a weather and air-quality precaution, not medical diagnosis or treatment advice.</p></section>}
function BetterPlanner({healthMode,demoMode}:any){
 const [laundryMode,setLaundryMode]=useState<'indoor'|'outdoor'>('outdoor'),[fixingId,setFixingId]=useState<string|null>(null),[now,setNow]=useState(Date.now())
 const [wake,setWake]=useState(''),[sleep,setSleep]=useState(''),[walk,setWalk]=useState(''),[laundry,setLaundry]=useState(false),[commitments,setCommitments]=useState<any[]>([]),[title,setTitle]=useState(''),[commitTime,setCommitTime]=useState(''),[commitDuration,setCommitDuration]=useState(''),[plan,setPlan]=useState<any>(null),[notice,setNotice]=useState(''),[loading,setLoading]=useState(false),[healthWarnings,setHealthWarnings]=useState<any>({}),[alerts,setAlerts]=useState<any[]>([])
 useEffect(()=>{fetch('/api/profile').then(r=>r.ok?r.json():{}).then(p=>{if(p.wake_time)setWake(p.wake_time);if(p.sleep_time)setSleep(p.sleep_time);if(p.walking_minutes)setWalk(String(p.walking_minutes));if(p.mode==='indoor'||p.mode==='outdoor')setLaundryMode(p.mode);setLaundry(Boolean(p.laundry_needed))}).catch(()=>{});fetch('/api/routines').then(r=>r.ok?r.json():{}).then(r=>setCommitments(Array.isArray(r.commitments)?r.commitments:[])).catch(()=>{})},[])
 useEffect(()=>{if(healthMode)fetch('/api/health-guard/alerts/local-user').then(r=>r.ok?r.json():{alerts:[]}).then(x=>setAlerts(x.alerts||[])).catch(()=>{})},[healthMode])
 useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),60000);return()=>window.clearInterval(timer)},[])
 const complete=Boolean(wake&&sleep&&Number(walk)>=10&&Number(walk)<=180); const addCommitment=()=>{if(!title.trim()||!commitTime||!commitDuration)return setNotice('Add a commitment name, start time, and duration first.');const added={title:title.trim(),start_time:commitTime,duration_minutes:Number(commitDuration)};setCommitments(c=>[...c,added]);if(healthMode&&/walk/i.test(added.title)&&weather.city!=='Choose a location'){fetch('/api/health-guard/evaluate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:'local-user',planned_walk_time:added.start_time,baseline_walk_time:wake||added.start_time,sensitivity_level:'normal',city:weather.city,demo_mode:demoMode})}).then(r=>r.ok?r.json():Promise.reject()).then(r=>setHealthWarnings((x:any)=>({...x,[`${added.title}-${added.start_time}`]:r}))).catch(()=>{})}setTitle('');setCommitTime('');setCommitDuration('');setNotice('')}
 const generate=async()=>{
  if(!wake||!sleep||!walk)return setNotice('Add your wake time, sleep time, and preferred walk duration first.')
  if(Number(walk)<10||Number(walk)>180)return setNotice('Walk length must be between 10 and 180 minutes.')
  if(!weather.latitude)return setNotice('Choose a location first so we can use its live hourly forecast.')
  setLoading(true);setNotice('')
  try{
   const describeFailure=async(response:Response)=>{
    try{const body=await response.json();return typeof body.detail==='string'?body.detail:body.detail?JSON.stringify(body.detail):`HTTP ${response.status}`}
    catch{return response.statusText||`HTTP ${response.status}`}
   }
   const forecastResponse=await fetch(`/api/weather/forecast?latitude=${weather.latitude}&longitude=${weather.longitude}`)
   if(!forecastResponse.ok)throw new Error(`Forecast request failed: ${await describeFailure(forecastResponse)}`)
   const forecast=await forecastResponse.json()
   const airByTime=forecast.air_quality_hourly||[]
   const hours=forecast.hourly.filter((h:any)=>!h.is_observed).slice(0,24).map((h:any)=>{
    const air=airByTime.find((airHour:any)=>airHour.time===h.time)
    return {time:h.time,temperature:h.temperature,humidity:h.humidity,wind_kph:h.wind_kph,precipitation_probability:h.precipitation_probability,condition:h.condition,european_aqi:air?.european_aqi??null,pm2_5:air?.pm2_5??null,cloud_cover:h.cloud_cover,solar_radiation_w_m2:h.solar_radiation_w_m2}
   })
   const profile={wake_time:wake,sleep_time:sleep,walking_minutes:Number(walk),laundry_needed:laundry,mode:laundryMode}
   await Promise.all([fetch('/api/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(profile)}),fetch('/api/routines',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({commitments})})])
   const planResponse=await fetch('/api/planner/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:new Date().toISOString().slice(0,10),profile,commitments,hourly:hours,forecast_fetched_at:forecast.timestamp})})
   if(!planResponse.ok)throw new Error(`Planner request failed: ${await describeFailure(planResponse)}`)
   const next=await planResponse.json()
   setPlan(next);setFixingId(null)
  }catch(error:any){setNotice(error.message?`Could not generate the plan: ${error.message}`:'Could not generate the plan. Check your connection and try again.')}
  finally{setLoading(false)}
 }
 const reschedule=async(item:any,time:string)=>{
  if(!time)return
  try{
   const response=await fetch('/api/planner/reschedule',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan,item_id:item.id,new_time:time})})
   if(!response.ok)throw new Error()
   const data=await response.json()
   if(!data.updated)throw new Error(data.message||'This item could not be moved.')
   setPlan(data.plan);setFixingId(null);setNotice('')
  }catch(error:any){setNotice(error.message||'The planner could not save that time.')}
 }
 const forecastFetchedAt=plan?.forecast_fetched_at?new Date(plan.forecast_fetched_at).getTime():null
 const forecastAge=forecastFetchedAt===null||!Number.isFinite(forecastFetchedAt)?null:Math.max(0,Math.floor((now-forecastFetchedAt)/60000))
 const forecastIsStale=Boolean(plan?.stale_forecast||forecastAge!==null&&forecastAge>30)
 return <><PageTitle eyebrow="MY PLANNER" title="Plan a day that fits your real life" text="Tell us your available hours and commitments once. We keep fixed plans fixed, then use the live hourly forecast for your flexible tasks."/>
 <div className="grid gap-5 xl:grid-cols-[.82fr_1.18fr]">
  <section className="card p-5 md:p-6">
   <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#EAF3FF] text-[#2775CC]"><CalendarDays size={20}/></span><div><h3 className="section-title">Your day, in three small steps</h3><p className="text-xs text-slate-500">Everything here is saved on this device.</p></div></div>
   <div className="mt-6">
    <p className="text-xs font-bold tracking-[.12em] text-[#3D8BDB]">1 · AVAILABLE HOURS</p>
    <div className="mt-3 grid grid-cols-2 gap-3"><label className="text-sm font-semibold">Wake up<input value={wake} onChange={e=>setWake(e.target.value)} type="time" className="mt-1.5 block w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-sky"/></label><label className="text-sm font-semibold">Sleep<input value={sleep} onChange={e=>setSleep(e.target.value)} type="time" className="mt-1.5 block w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-sky"/></label></div>
    <label className="mt-4 block text-sm font-semibold">Preferred walk length (minutes)<input value={walk} onChange={e=>setWalk(e.target.value.replace(/\D/g,''))} inputMode="numeric" placeholder="For example, 30" className="mt-1.5 block w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-sky"/></label>
    <label className="mt-4 flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 text-sm"><span><b className="block">I need to do laundry</b><small className="text-slate-500">We’ll look for a lower-risk drying start.</small></span><input checked={laundry} onChange={e=>setLaundry(e.target.checked)} type="checkbox" className="h-4 w-4 accent-[#2775CC]"/></label>
    {laundry&&<label className="mt-3 block text-sm font-semibold">Drying mode<select value={laundryMode} onChange={e=>setLaundryMode(e.target.value as 'indoor'|'outdoor')} className="mt-1.5 block w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-sky"><option value="outdoor">Outdoor</option><option value="indoor">Indoor</option></select></label>}
   </div>
   <div className="mt-6 border-t border-slate-100 pt-5">
    <p className="text-xs font-bold tracking-[.12em] text-[#3D8BDB]">2 · FIXED COMMITMENTS</p><p className="mt-2 text-sm text-slate-500">Add work, school, appointments, or anything the planner must not move automatically.</p>
    <div className="mt-3 grid grid-cols-2 gap-2"><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Doctor appointment" className="col-span-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-sky"/><input value={commitTime} onChange={e=>setCommitTime(e.target.value)} type="time" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-sky"/><input value={commitDuration} onChange={e=>setCommitDuration(e.target.value.replace(/\D/g,''))} inputMode="numeric" placeholder="Minutes" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-sky"/></div>
    <button onClick={addCommitment} className="mt-2 rounded-lg px-2 py-1 text-xs font-bold text-[#2775CC]">+ Add commitment</button>
    {commitments.length>0&&<div className="mt-2 space-y-2">{commitments.map((c,i)=>{const warning=healthWarnings[`${c.title}-${c.start_time}`];return <div key={`${c.title}${i}`} className="rounded-lg bg-slate-50 px-3 py-2 text-xs"><div className="flex items-center justify-between"><span><b>{c.start_time}</b> · {c.title} · {c.duration_minutes} min</span><button onClick={()=>setCommitments(x=>x.filter((_,n)=>n!==i))} aria-label={`Remove ${c.title}`} className="text-slate-400 hover:text-red-600"><X size={14}/></button></div>{(warning?.risk_level==='high'||warning?.risk_level==='critical')&&<div className="mt-2 rounded-lg bg-[#FFF0F0] p-2 text-xs text-[#A64343]"><b>This walk falls in a high-risk cold window.</b> Delay by {warning.recommended_delay_minutes} minutes? {warning.alternative_window&&<button onClick={()=>setCommitments(xs=>xs.map((item,n)=>n===i?{...item,start_time:warning.alternative_window.start}:item))} className="ml-1 font-bold underline">Reschedule</button>}</div>}</div>})}</div>}
   </div>
   <button onClick={generate} disabled={!complete||loading} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-ink py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-45">{loading?'Creating your plan…':'Create my weather-aware plan'} <ArrowRight size={17}/></button>
   {notice&&<p role="status" className="mt-3 text-center text-xs text-[#A64343]">{notice}</p>}
   {healthMode&&<div className="mt-5 border-t border-slate-100 pt-4"><p className="text-xs font-bold tracking-[.12em] text-[#3D8BDB]">FAMILY ALERT HISTORY</p>{alerts.length===0?<p className="mt-2 text-xs text-slate-500">No family alerts have been sent.</p>:alerts.slice(0,3).map((alert:any,i:number)=><p key={i} className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600"><b className="capitalize">{alert.risk_level}</b> · {alert.delivery_mode} · {new Date(alert.created_at).toLocaleString()}</p>)}</div>}
  </section>
 <section className="card overflow-hidden">
  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5 md:p-6">
   <div><h3 className="section-title">Your suggested timeline</h3><p className="mt-1 text-sm text-slate-500">{plan?'Built from your saved details and the next 24 hours of forecast data.':'Complete the setup to generate a plan.'}</p></div>
   <div className="flex flex-wrap items-center gap-2">
    {plan&&<span className={'rounded-full px-3 py-1.5 text-xs font-semibold '+(forecastIsStale?'bg-[#FFF6E7] text-[#A76611]':'bg-slate-100 text-slate-600')}>{forecastAge===null?'Update time unavailable':`Updated ${forecastAge} min ago`}</span>}
    {plan&&forecastIsStale&&<button type="button" onClick={generate} disabled={loading} className="rounded-lg border border-[#E6C98C] px-3 py-2 text-xs font-bold text-[#8B631B] disabled:opacity-50">Refresh forecast</button>}
    <button type="button" onClick={generate} disabled={!complete||loading} className="rounded-lg bg-ink px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-45">{loading?'Replanning…':'Replan'}</button>
   </div>
  </div>
  {!plan?<div className="grid min-h-[480px] place-items-center p-8 text-center"><div className="max-w-sm"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><CalendarDays size={25}/></span><h4 className="mt-4 font-bold">No generic schedule here</h4><p className="mt-2 text-sm leading-6 text-slate-500">Set your hours and commitments on the left. We’ll suggest only flexible tasks that fit around them and explain every choice.</p></div></div>:<>
   <div className="p-5 md:p-6">
    <div className="rounded-xl bg-[#F6FAFF] p-4 text-sm leading-6 text-slate-600"><b className="text-ink">How this plan works: </b>{plan.explanation}</div>
    <div className="mt-5 space-y-3">{plan.items.map((item:any)=><article key={item.id} className={'rounded-xl border p-4 '+(item.warning||item.needs_attention?'border-[#F4D4A4] bg-[#FFF9F0]':item.fixed?'border-slate-200 bg-slate-50':'border-[#C9DDF1] bg-white')}>
     <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
       <div className="flex flex-wrap items-center gap-2"><span className="rounded bg-white px-2 py-1 text-xs font-bold text-slate-600 shadow-sm">{item.time||'Needs your choice'}</span><span className={'text-[11px] font-bold '+(item.fixed?'text-slate-500':'text-[#2775CC]')}>{item.fixed?'FIXED':'FLEXIBLE'}</span></div>
       <h4 className="mt-3 text-sm font-bold">{item.title} <span className="font-normal text-slate-500">· {item.duration_minutes} min</span></h4>
       {(item.warning||item.needs_attention)&&<p role="status" className="mt-2 rounded-lg bg-[#FFF0F0] p-2 text-xs leading-5 text-[#A64343]">{item.warning||'This activity needs your attention.'}</p>}
       <details className="mt-3 max-w-xl">
        <summary className="cursor-pointer text-xs font-bold text-[#2775CC]">Why?</summary>
        <div className="mt-2 rounded-lg bg-white/80 p-3"><p className="text-xs leading-5 text-slate-600">{item.reason}</p>{item.factors?.length>0&&<ul className="mt-2 space-y-1 text-xs text-slate-500">{item.factors.slice(0,2).map((factor:string,index:number)=><li key={index}>• {factor}</li>)}</ul>}</div>
       </details>
      </div>
      <div className="flex flex-wrap items-end gap-2">
       {(item.warning||item.needs_attention)&&<button type="button" onClick={()=>item.suggested_time?reschedule(item,item.suggested_time):setFixingId(item.id)} className="rounded-lg bg-[#2775CC] px-3 py-2 text-xs font-bold text-white">Fix{item.suggested_time?` · ${item.suggested_time}`:''}</button>}
       {!item.fixed&&<label className="text-xs font-semibold text-slate-500">Move to<input defaultValue={item.time||''} onBlur={e=>reschedule(item,e.target.value)} type="time" className="mt-1 block rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-ink outline-none focus:border-sky"/></label>}
       {fixingId===item.id&&!item.suggested_time&&<label className="text-xs font-semibold text-slate-500">Choose time<input autoFocus defaultValue={item.time||''} onBlur={e=>reschedule(item,e.target.value)} type="time" className="mt-1 block rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-ink outline-none focus:border-sky"/></label>}
      </div>
     </div>
    </article>)}</div>
   </div>
   <div className="border-t border-slate-100 bg-slate-50 p-4 text-xs text-slate-500">Fixed commitments are never moved automatically. Use Fix to apply a weather suggestion or choose a different time.</div>
  </>}
 </section></div></>}
export default App
