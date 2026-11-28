const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const PYTHON_WORKER_URL = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';

// --- CẤU HÌNH API LC79X ---
const LC79_API_BASE = 'https://wtx.tele68.com'; 
const LOGIN_URL = `${LC79_API_BASE}/v1/user/login`; 
const ENDPOINTS = {
    TX: `${LC79_API_BASE}/v1/tx/lite-sessions?cp=R&cl=R&pf=web&at=`
};

let globalState = {
    currentSession: 0,
    history: [],
    isRunning: false,
    accessToken: null,
    username: null,
    errorMsg: null
};

// --- HÀM ĐĂNG NHẬP (Lấy Token) ---
async function loginToLC79(username, password) {
    try {
        console.log(`[AUTH] Đang đăng nhập: ${username}...`);
        // Lưu ý: Cấu trúc payload có thể thay đổi tùy theo web thực tế
        const response = await axios.post(LOGIN_URL, {
            username: username,
            password: password
        }, {
            headers: { 
                'Content-Type': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            timeout: 5000
        });

        if (response.data && response.data.accessToken) {
            globalState.accessToken = response.data.accessToken;
            globalState.username = username;
            globalState.errorMsg = null;
            console.log("[AUTH] Đăng nhập thành công.");
            return true;
        }
        globalState.errorMsg = "Sai tài khoản hoặc mật khẩu";
        return false;
    } catch (error) {
        globalState.errorMsg = error.response ? error.response.data.message : error.message;
        console.error("[AUTH] Lỗi:", globalState.errorMsg);
        return false;
    }
}

// --- API LOGIN CHO FRONTEND ---
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: "Thiếu thông tin" });

    const success = await loginToLC79(username, password);
    if (success) {
        res.json({ success: true, message: "Đăng nhập thành công" });
    } else {
        res.status(401).json({ success: false, message: globalState.errorMsg });
    }
});

// --- HÀM FETCH DỮ LIỆU THẬT ---
async function fetchRealData() {
    if (!globalState.accessToken) return;

    try {
        const response = await axios.get(ENDPOINTS.TX + globalState.accessToken, {
            headers: { 
                'Accept': 'application/json',
                'Authorization': `Bearer ${globalState.accessToken}`
            },
            timeout: 5000
        });

        if (response.data && response.data.list) {
            const list = response.data.list;
            globalState.currentSession = list[0].id;
            
            globalState.history = list.slice(0, 50).map(item => ({
                session: item.id,
                dices: item.dices,
                total: item.dices.reduce((a, b) => a + b, 0),
                raw: item.resultTruyenThong, 
                // Logic đánh giá (Sẽ được cập nhật nếu có lưu lịch sử dự đoán)
                prediction: item.resultTruyenThong, 
                evalStatus: 'pending' 
            }));
        }
    } catch (error) {
        if (error.response && error.response.status === 401) {
            console.log("[AUTH] Token hết hạn.");
            globalState.accessToken = null; // Yêu cầu login lại
        }
    }
}

// Tự động fetch mỗi 3 giây
setInterval(fetchRealData, 3000);

// --- API CUNG CẤP TRẠNG THÁI CHO FRONTEND ---
app.get('/api/status', (req, res) => {
    res.json({ 
        status: 'ok', 
        data: {
            currentSession: globalState.currentSession,
            history: globalState.history,
            isLoggedIn: !!globalState.accessToken,
            username: globalState.username
        } 
    });
});

// --- API GỌI PYTHON PHÂN TÍCH ---
app.post('/api/analyze', async (req, res) => {
    try {
        const analyzeRes = await axios.post(`${PYTHON_WORKER_URL}/analyze`, {
            history: globalState.history.slice(0, 6).map(h => h.raw)
        });
        res.json(analyzeRes.data);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.listen(PORT, () => console.log(`Gateway running on port ${PORT}`));
