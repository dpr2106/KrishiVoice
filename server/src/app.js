const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { seed } = require('./db/seed');
const bookingRoutes = require('./routes/booking');

// Auto-seed database on startup if empty
seed();

const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'krishivoice-server',
    timestamp: new Date().toISOString()
  });
});

// API routes
app.use('/api', bookingRoutes);

// Serve static frontend in production/Docker if built client exists
const clientDistPath = path.join(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

module.exports = app;
