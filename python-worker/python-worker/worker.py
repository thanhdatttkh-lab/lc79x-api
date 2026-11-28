from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import requests
import time
import logging

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger("BettingWorker")

app = FastAPI(title="LC79X VIP Betting Worker")

class BetRequest(BaseModel):
    session: int
    amount: int
    type: str

class PredictionRequest(BaseModel):
    history: list # Danh sách kết quả các phiên trước (VD: ["TAI", "XIU", "TAI", "TAI", "TAI"])

# Endpoint nhà cái play.lc79x.bet
LC79_BET_URL = "https://api.play.lc79x.bet/v1/tx/bet" 
# Token này cần được cập nhật thường xuyên từ trình duyệt
LC79_TOKEN = "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." 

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
        "Origin": "https://play.lc79x.bet",
        "Referer": "https://play.lc79x.bet/"
    }

    try:
        # Giả lập độ trễ mạng thực tế (nếu chạy server nước ngoài)
        start_time = time.time()
        response = requests.post(LC79_BET_URL, json=payload, headers=headers, timeout=5)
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

# THUẬT TOÁN PHÂN TÍCH CẦU & LỌC NHIỄU
@app.post("/analyze")
async def analyze_trend(req: PredictionRequest):
    results = req.history
    if len(results) < 6:
        return {"prediction": "TAI", "confidence": 50, "pattern": "Chưa đủ dữ liệu (Cần >= 6 phiên)"}

    # Lấy 6 phiên gần nhất
    recent = results[:6]
    last = recent[0]
    
    # 1. Kiểm tra cầu Bệt (Streak)
    streak_count = 1
    for r in recent[1:]:
        if r == last:
            streak_count += 1
        else:
            break

    # 2. Kiểm tra cầu 1-1 (Zigzag)
    is_zigzag = True
    for i in range(len(recent) - 1):
        if recent[i] == recent[i+1]:
            is_zigzag = False
            break

    # 3. Logic ra quyết định (Bộ lọc nhiễu)
    pred = ""
    conf = 0
    pattern_name = ""

    if streak_count >= 3:
        # Bệt quá 3 tay -> Đánh bẻ (Bẻ cầu)
        pred = "XIU" if last == "TAI" else "TAI"
        conf = 75
        pattern_name = f"Bệt {streak_count} tay -> Bẻ"
        
        # Cảnh báo: Nếu bệt > 6 tay, rủi ro rất cao (nên bỏ qua)
        if streak_count >= 6:
            return {"prediction": "SKIP", "confidence": 0, "pattern": "Bệt quá dài, rủi ro cao. Bỏ qua phiên."}

    elif is_zigzag:
        # Cầu 1-1 đang chạy -> Đánh nối cầu
        pred = "XIU" if last == "TAI" else "TAI"
        conf = 85
        pattern_name = "Cầu 1-1 (Zigzag)"
        
    else:
        # Cầu hỗn hợp -> Đánh theo xu hướng ngắn hạn (3 phiên)
        tai_count = recent.count("TAI")
        if tai_count >= 4:
            pred = "XIU"
            conf = 60
            pattern_name = "Đảo xu hướng (Áp đảo Tài)"
        elif tai_count <= 2:
            pred = "TAI"
            conf = 60
            pattern_name = "Đảo xu hướng (Áp đảo Xỉu)"
        else:
            pred = "TAI" if last == "XIU" else "XIU"
            conf = 55
            pattern_name = "Bám xu hướng (Hỗn hợp)"

    return {"prediction": pred, "confidence": conf, "pattern": pattern_name}
