"""Server-side Groq integration for plain-language What If explanations."""
import os
import httpx

GROQ_URL='https://api.groq.com/openai/v1/chat/completions'

async def explain_simulation(query:str, simulation:dict) -> str:
    key=os.getenv('GROQ_API_KEY')
    if not key:
        raise RuntimeError('Groq is not configured. Add GROQ_API_KEY to backend/.env and restart the server.')
    changed=simulation['changed_forecast']
    activities=simulation['affected_activities']
    facts='; '.join(f"{a['activity']}: {a['suitability']} ({a['score']}/100), {', '.join(a['reasons'])}" for a in activities)
    system=("You are WinterWise’s What If assistant. Explain a hypothetical weather scenario in everyday language. "
            "Use ONLY the structured facts supplied. Do not claim a real forecast changed, do not make up time windows, traffic, health advice, or measurements. "
            "Be warm, concise, and clear that this is hypothetical.")
    user=(f"User question: {query}\nHypothetical conditions: temperature {changed.temperature}°C, humidity {changed.humidity}%, "
          f"wind {changed.wind_kph} km/h, precipitation probability {changed.precipitation_probability}%.\n"
          f"Calculated effects: {facts}")
    payload={'model':os.getenv('GROQ_MODEL','openai/gpt-oss-20b'),'temperature':0.2,'max_tokens':220,'messages':[{'role':'system','content':system},{'role':'user','content':user}]}
    try:
        async with httpx.AsyncClient(timeout=18) as client:
            response=await client.post(GROQ_URL,headers={'Authorization':f'Bearer {key}','Content-Type':'application/json'},json=payload)
            response.raise_for_status()
            content=response.json()['choices'][0]['message']['content']
    except (httpx.HTTPError,KeyError,IndexError) as exc:
        raise RuntimeError('Groq could not generate an explanation right now. Please try again.') from exc
    return content.strip()
