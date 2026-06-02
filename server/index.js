const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const cors = require('cors');
const { Server } = require('socket.io');
require('dotenv').config();

const socketHandler = require('./sockets');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  maxHttpBufferSize: 20e6, // 20 MB — enough for PDFs and images sent as base64
});

app.set('io', io);
app.use(cors());
app.use(express.json());

// Health check — useful to confirm the server is up
app.get('/', (req, res) => res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }));

// Socket always starts — works even without MongoDB
socketHandler(io);

const PORT    = process.env.PORT    || 5001;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/dashboard_mvp';

// Try MongoDB — mount REST routes only when connected, but don't block the server
mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    app.use('/api/auth',  require('./routes/auth'));
    app.use('/api/class', require('./routes/class'));
    app.use('/api/poll',  require('./routes/poll'));
    app.use('/api/quiz',  require('./routes/quiz'));
    app.use('/api/chat',  require('./routes/chat'));
  })
  .catch(err => {
    console.warn(`MongoDB unavailable — socket-only mode (messages stored in memory): ${err.message}`);
  });

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
