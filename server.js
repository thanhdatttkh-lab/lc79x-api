const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const PYTHON_WORKER_URL = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';

// CẤU HÌNH API LC79X
const LC79_API_BASE = 'https://wtx.tele68.com'; 
const LOGIN_URL = `${LC79_API_BASE}/v1/user/login`; // Endpoint Login (Cần kiểm tra lại qua Network)
const ENDPOINTS = {
    TX: `${LC79_API_BASE}/v1/tx/lite-sessions?cp=R&cl=R&pf=web&at=`
};

let globalState = {
    currentSession: 0,
    history: [],
    isRunning: false,
    accessToken: null, // Lưu Token động sau khi login
    username: null
};

// HÀM ĐĂNG NHẬP TỰ ĐỘNG (Lấy Token)
async function loginToLC79(username, password) {
    try {
        console.log(`[AUTH] Đang đăng nhập cho tài khoản: ${username}...`);
        // Lưu ý: Payload cần điều chỉnh theo đúng cấu trúc API của LC79X
        const response = await axios.post(LOGIN_URL, {
            username: username,
            password: password,
            // Có thể cần thêm captcha, deviceId tùy vào web
        }, {
            headers: { 'Content-Type': 'application/json' },
            timeout: 5000
        });

        if (response.data && response.data.accessToken) {
            globalState.accessToken = response.data.accessToken;
            globalState.username = username;
            console.log("[AUTH] Đăng nhập thành công. Đã lấy Token.");
            return true;
        }
        throw new Error("Sai tài khoản hoặc mật khẩu");
    } catch (error) {
        console.error("[AUTH] Lỗi đăng nhập:", error.response ? error.response.data : error.message);
        return false;
    }
}

// API cho phép Frontend gửi Tài khoản/Mật khẩu lên
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: "Thiếu thông tin" });

    const success = await loginToLC79(username, password);
    if (success) {
        res.json({ success: true, message: "Đăng nhập thành công" });
    } else {
        res.status(401).json({ success: false, message: "Sai tài khoản hoặc lỗi kết nối" });
    }
});

// Hàm lấy dữ liệu thật (Sử dụng Token động)
async function fetchRealData() {
    if (!globalState.accessToken) return; // Chưa login thì bỏ qua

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
                prediction: item.resultTruyenThong, 
                evalStatus: 'pending'
            }));
        }
    } catch (error) {
        if (error.response && error.response.status === 401) {
            console.log("[AUTH] Token hết hạn. Vui lòng đăng nhập lại.");
            globalState.accessToken = null;
        }
    }
}

setInterval(fetchRealData, 3000);

// Các API cũ giữ nguyên
app.get('/api/status', (req, res) => {
    res.json({ status: 'ok', data: globalState });
});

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
