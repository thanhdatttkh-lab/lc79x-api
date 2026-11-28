from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import requests
import time
import logging

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger("BettingWorker")

app = FastAPI(title="LC79X Betting Worker")

class BetRequest(BaseModel):
    session: int
    amount: int
    type: str

LC79_BET_URL = "https://wtx.tele68.com/v1/tx/bet"
LC79_TOKEN = "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJjb2RlIjowLCJtZXNzYWdlIjoiU3VjY2VzcyIsIm5pY2tOYW1lIjoiYURhZmQxMjQiLCJhY2Nlc3NUb2tlbiI6ImNlMTFhMjQ1YTllNzY0MTA5NzViMjI3YmQ2YTA1MGZiIiwiaXNMb2dpbiI6dHJ1ZSwibW9uZXkiOjAsImlkIjoiODc2NTMyMyIsInVzZXJuYW1lIjoiZGF0a2cxNDc1NjgiLCJpYXQiOjE3OTQ4MzM4MjIsImV4cCI6MTc5NDg2MjYyMn0.cHKtwUZTSUyFmcnE1lg7YdNNM09YoBnHD6s9pkBw0_w"

@app.post("/execute-bet")
async def execute_bet(req: BetRequest):
    logger.info(f"Received bet request: Session {req.session}, Type {req.type}, Amount {req.amount}")
    
    payload = {
        "session": req.session,
        "amount": req.amount,
        "type": req.type,
        "timestamp": int(time.time() * 1000)
    }

    headers = {
        "Accept": "application/json, text/plain, */*",
        "Authorization": LC79_TOKEN,
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Origin": "https://lc79x.com",
        "Referer": "https://lc79x.com/"
    }

    start_time = time.time()
    try:
        response = requests.post(LC79_BET_URL, json=payload, headers=headers, timeout=3)
        latency = (time.time() - start_time) * 1000
        
        logger.info(f"API Response: Status {response.status_code} | Latency: {latency:.2f}ms")

        if response.status_code == 200:
            return {"status": "success", "latency_ms": latency, "data": response.json()}
        else:
            logger.error(f"Bet failed: {response.text}")
            raise HTTPException(status_code=response.status_code, detail=response.text)

    except requests.exceptions.Timeout:
        raise HTTPException(status_code=504, detail="Betting request timed out")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
