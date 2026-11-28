const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const PYTHON_WORKER_URL = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';

let globalState = {
    currentSession: 385515,
    history: ["TAI", "XIU", "TAI", "XIU", "TAI", "XIU"],
    balance: 1000000,
    isRunning: false,
    baseBet: 10000,
    currentBet: 10000,
    consecutiveLosses: 0,
    maxLossStreak: 3,
    stopWinAmount: 500000,
    initialBalance: 1000000
};

app.get('/', (req, res) => {
    res.send('LC79X Gateway is running!');
});

app.get('/api/status', (req, res) => {
    res.json({ status: 'ok', data: globalState });
});

app.post('/api/toggle', (req, res) => {
    globalState.isRunning = !globalState.isRunning;
    if (globalState.isRunning) {
        globalState.currentBet = globalState.baseBet;
        globalState.consecutiveLosses = 0;
        globalState.initialBalance = globalState.balance;
    }
    res.json({ success: true, isRunning: globalState.isRunning });
});

app.post('/api/auto-bet', async (req, res) => {
    if (!globalState.isRunning) return res.json({ message: "Tool đang tắt" });

    const profit = globalState.balance - globalState.initialBalance;
    if (profit >= globalState.stopWinAmount) {
        globalState.isRunning = false;
        return res.json({ message: "Đạt mục tiêu Stop Win. Đã dừng." });
    }
    if (globalState.consecutiveLosses >= globalState.maxLossStreak) {
        globalState.isRunning = false;
        return res.json({ message: `Thua liên tiếp ${globalState.maxLossStreak} tay. Đã dừng.` });
    }

    try {
        const analyzeRes = await axios.post(`${PYTHON_WORKER_URL}/analyze`, {
            history: globalState.history.slice(0, 6)
        });

        const { prediction, confidence, pattern } = analyzeRes.data;

        if (prediction === "SKIP" || confidence < 60) {
            return res.json({ message: "Tín hiệu yếu. Bỏ qua.", pattern });
        }

        const nextSession = globalState.currentSession + 1;
        const betAmount = globalState.currentBet;

        const betRes = await axios.post(`${PYTHON_WORKER_URL}/execute-bet`, {
            session: nextSession,
            amount: betAmount,
            type: prediction
        }, { timeout: 5000 });

        globalState.balance -= betAmount;
        globalState.currentSession = nextSession;
        
        res.json({ 
            success: true, 
            action: `Đặt ${prediction} phiên ${nextSession} - ${betAmount}đ`,
            pattern,
            workerData: betRes.data
        });

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/update-result', (req, res) => {
    const { result } = req.body;
    
    globalState.history.unshift(result);
    if (globalState.history.length > 50) globalState.history.pop();

    const isWin = false;

    if (isWin) {
        globalState.consecutiveLosses = 0;
        globalState.currentBet = globalState.baseBet;
        globalState.balance += (globalState.currentBet * 1.98);
    } else {
        globalState.consecutiveLosses++;
        globalState.currentBet = globalState.currentBet * 2.2;
    }

    res.json({ success: true, state: globalState });
});

app.listen(PORT, () => console.log(`Gateway running on port ${PORT}`));
