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
    history: [],
    balance: 1000000,
    isRunning: false
};

app.get('/api/status', (req, res) => {
    res.json({ status: 'ok', data: globalState });
});

app.post('/api/toggle', (req, res) => {
    globalState.isRunning = !globalState.isRunning;
    res.json({ success: true, isRunning: globalState.isRunning });
});

app.post('/api/bet', async (req, res) => {
    const { session, amount, type } = req.body;
    if (!session || !amount || !type) return res.status(400).json({ error: 'Missing required fields' });

    try {
        const response = await axios.post(`${PYTHON_WORKER_URL}/execute-bet`, {
            session, amount, type
        }, { timeout: 5000 });
        res.json({ success: true, workerResponse: response.data });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to communicate with worker', details: error.message });
    }
});

setInterval(() => {
    if (globalState.isRunning) globalState.currentSession++;
}, 45000);

app.listen(PORT, () => console.log(`Gateway running on port ${PORT}`));
