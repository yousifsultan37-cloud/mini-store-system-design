import express from 'express';

const app = express();
const PORT = process.env.PORT || 3000;

// السماح للسيرفر بقراءة بيانات JSON في الـ Request Body
app.use(express.json());

// Health Check Endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`Mini Store server running on http://localhost:${PORT}`);
});