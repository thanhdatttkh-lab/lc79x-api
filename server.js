const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const PYTHON_WORKER_URL = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';

// CẤU HÌNH API LC79X
const ENDPOINTS = {
    TX: 'https://wtx.tele68.com/v1/tx/lite-sessions?cp=R&cl=R&pf=web&at=',
    MD5: 'https://wtxmd52.tele68.com/v1/txmd5/lite-sessions?cp=R&cl=R&pf=web&at='
};

const LC79_TOKEN = "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."; // DÁN TOKEN THẬT VÀO ĐÂY

let globalState = {
    TX: { session: 0, history: [], isLoggedIn: false },
    MD5: { session: 0, history: [], isLoggedIn: false }
};

// Hàm fetch dữ liệu (Xử lý song song TX & MD5)
async function fetchData(board) {
    if (!LC79_TOKEN || LC79_TOKEN.length < 50) return;

    try {
        const response = await axios.get(ENDPOINTS[board] + LC79_TOKEN.replace('Bearer ', ''), {
            headers: { 'Accept': 'application/json', 'Authorization': LC79_TOKEN },
            timeout: 5000
        });

        if (response.data && response.data.list) {
            const list = response.data.list;
            globalState[board].session = list[0].id;
            globalState[board].isLoggedIn = true;
            
            globalState[board].history = list.slice(0, 50).map(item => ({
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
            globalState[board].isLoggedIn = false;
            console.log(`[AUTH] Token bàn ${board} hết hạn.`);
        }
    }
}

// Tự động fetch dữ liệu mỗi 2.5 giây
setInterval(() => {
    fetchData('TX');
    fetchData('MD5');
}, 2500);

// API cho Frontend
app.get('/api/status', (req, res) => {
    res.json({ status: 'ok', data: globalState });
});

app.post('/api/analyze', async (req, res) => {
    try {
        const analyzeRes = await axios.post(`${PYTHON_WORKER_URL}/analyze`, {
            history: req.body.history // Gửi mảng history hiện tại sang Python để phân tích
        });
        res.json(analyzeRes.data);
    } catch (error) {
        res.status(500).json({ error: "Python Worker offline" });
    }
});

app.listen(PORT, () => console.log(`Gateway running on port ${PORT}`));
