import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import mongoose from 'mongoose';
import { nanoid } from 'nanoid';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { connectDb, dbStatus } from './connectDb/index.js';

dotenv.config();

const PORT = process.env.PORT || 5001;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/teacher_sense';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const ALLOWED_ORIGINS = (process.env.FRONTEND_URL || '').split(',').filter(Boolean);
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

// MongoDB models
const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['admin', 'student'], required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

const ParticipantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    role: { type: String, enum: ['teacher', 'student'], required: true },
    socketId: { type: String },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const MeetingSchema = new mongoose.Schema(
  {
    code: { type: String, unique: true, index: true },
    hostName: { type: String, required: true },
    active: { type: Boolean, default: true },
    locked: { type: Boolean, default: false },
    lobby: [
      {
        socketId: String,
        name: String,
        role: { type: String, enum: ['teacher', 'student'] },
        joinedAt: { type: Date, default: Date.now },
      },
    ],
    participants: [ParticipantSchema],
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

// Session/student schemas for dashboard feature
const StudentSchema = new mongoose.Schema(
  {
    id: { type: String, index: true },
    name: String,
    avatar_url: String,
    last_emotion: String,
    last_focus: Number,
    last_hr: Number,
    last_updated: Date,
  },
  { _id: false }
);

const SessionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    is_simulation: { type: Boolean, default: true },
    started_at: { type: Date, default: Date.now },
    students: [StudentSchema],
  },
  { versionKey: false }
);

const Meeting = mongoose.model('Meeting', MeetingSchema);
const Session = mongoose.model('Session', SessionSchema);
const User = mongoose.model('User', UserSchema);

// In-memory state for simulated metrics per meeting
const meetingState = new Map(); // code -> { metrics: Map(name -> latest), timers: Map(socketId -> timerId) }

// In-memory timers for sessions simulation
const sessionTimers = new Map(); // sessionId -> timerId

async function start() {
  await connectDb(MONGO_URI);
  if (mongoose.connection.readyState === 1) {
    console.log('MongoDB connected successfully');
  }

  const app = express();
  app.use(cors({ 
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (ALLOWED_ORIGINS.length === 0) return cb(null, true);
      if (ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
      // allow localhost any port
      if (/^http:\/\/localhost:\d+$/.test(origin)) return cb(null, true);
      return cb(new Error('CORS blocked for origin ' + origin));
    },
    credentials: true
  }));
  // parse JSON bodies and keep a raw copy for debugging malformed JSON
  app.use(express.json({
    verify: (req, _res, buf) => {
      try {
        req.rawBody = buf && buf.length ? buf.toString() : '';
      } catch (e) {
        req.rawBody = undefined;
      }
    },
  }));

  // Health
  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.get('/db/health', (_req, res) => res.json(dbStatus()));
  app.get('/db/check', (_req, res) => {
    const s = dbStatus();
    if (s.readyState === 1) return res.send('MongoDB connected successfully');
    return res.status(500).send(`MongoDB not connected (status=${s.status}, readyState=${s.readyState})`);
  });

  // Auth endpoints
  app.post('/api/auth/register', async (req, res) => {
    try {
      const { name, email, password, role } = req.body || {};
      console.log('POST /api/auth/register', { email, role });
      if (!name || !email || !password || !role) return res.status(400).json({ detail: 'name, email, password, role required' });
      if (!['admin','student'].includes(role)) return res.status(400).json({ detail: 'invalid role' });
      const existing = await User.findOne({ email });
      if (existing) return res.status(409).json({ detail: 'Email already registered' });
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);
      const user = await User.create({ name, email, passwordHash, role });
      const token = jwt.sign({ sub: user._id.toString(), email, role }, JWT_SECRET, { expiresIn: '7d' });
      res.status(201).json({ token, user: { id: user._id, name, email, role } });
    } catch (e) {
      console.error('Register error:', e?.message || e);
      res.status(500).json({ detail: 'Registration failed' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body || {};
      console.log('POST /api/auth/login', { email });
      if (!email || !password) return res.status(400).json({ detail: 'email and password required' });
      const user = await User.findOne({ email });
      if (!user) return res.status(401).json({ detail: 'Invalid credentials' });
      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) return res.status(401).json({ detail: 'Invalid credentials' });
      const token = jwt.sign({ sub: user._id.toString(), email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
      res.json({ token, user: { id: user._id, name: user.name, email, role: user.role } });
    } catch (e) {
      console.error('Login error:', e?.message || e);
      res.status(500).json({ detail: 'Login failed' });
    }
  });

  // Sessions API (for dashboard)
  app.get('/api/sessions', async (_req, res) => {
    const sessions = await Session.find({}).sort({ started_at: -1 });
    res.json(sessions.map((s) => ({ id: s._id, title: s.title, is_simulation: s.is_simulation, started_at: s.started_at })));
  });

  app.post('/api/sessions', async (req, res) => {
    const { title, is_simulation = true } = req.body || {};
    if (!title) return res.status(400).json({ detail: 'title required' });
    const session = await Session.create({ title, is_simulation, students: [] });
    res.status(201).json({ id: session._id, title: session.title, is_simulation: session.is_simulation, started_at: session.started_at });
  });

  app.post('/api/sessions/:id/seed', async (req, res) => {
    const { id } = req.params;
    const session = await Session.findById(id);
    if (!session) return res.status(404).json({ detail: 'not found' });
    const emotions = ['Engaged', 'Neutral', 'Bored', 'Confused', 'Frustrated'];
    const students = Array.from({ length: 20 }).map((_, idx) => ({
      id: nanoid(6),
      name: `Student ${idx + 1}`,
      avatar_url: '',
      last_emotion: emotions[Math.floor(Math.random() * emotions.length)],
      last_focus: Math.floor(50 + Math.random() * 50),
      last_hr: Math.floor(60 + Math.random() * 60),
      last_updated: new Date(),
    }));
    session.students = students;
    await session.save();
    res.json({ ok: true, count: students.length });
  });

  app.get('/api/sessions/:id', async (req, res) => {
    const session = await Session.findById(req.params.id);
    if (!session) return res.status(404).json({ detail: 'not found' });
    res.json({ id: session._id, title: session.title, is_simulation: session.is_simulation, started_at: session.started_at });
  });

  app.get('/api/sessions/:id/students', async (req, res) => {
    const session = await Session.findById(req.params.id);
    if (!session) return res.status(404).json({ detail: 'not found' });
    res.json(session.students);
  });

  function computeSummary(students) {
    if (!students || students.length === 0) return { overall_engagement: 0, students_needing_attention: 0, avg_focus: 0, avg_hr: 0, sentiment_distribution: {} };
    const distribution = {};
    let attn = 0, focusSum = 0, hrSum = 0;
    for (const s of students) {
      distribution[s.last_emotion] = (distribution[s.last_emotion] || 0) + 1;
      if (['Confused', 'Frustrated'].includes(s.last_emotion) || s.last_focus < 40) attn++;
      focusSum += s.last_focus;
      hrSum += s.last_hr;
    }
    const overall = Math.round((distribution['Engaged'] || 0) / students.length * 100);
    return {
      overall_engagement: overall,
      students_needing_attention: attn,
      avg_focus: Math.round(focusSum / students.length),
      avg_hr: Math.round(hrSum / students.length),
      sentiment_distribution: distribution,
    };
  }

  app.get('/api/sessions/:id/summary', async (req, res) => {
    const session = await Session.findById(req.params.id);
    if (!session) return res.status(404).json({ detail: 'not found' });
    res.json(computeSummary(session.students));
  });

  app.post('/api/sessions/:id/simulation/start', async (req, res) => {
    const { id } = req.params;
    const session = await Session.findById(id);
    if (!session) return res.status(404).json({ detail: 'not found' });
    if (sessionTimers.has(id)) return res.json({ ok: true });
    const room = `session:${id}`;
    const emotions = ['Engaged', 'Neutral', 'Bored', 'Confused', 'Frustrated'];
    const timer = setInterval(async () => {
      try {
        const s = await Session.findById(id);
        if (!s || s.students.length === 0) return;
        const idx = Math.floor(Math.random() * s.students.length);
        const st = s.students[idx];
        st.last_emotion = emotions[Math.floor(Math.random() * emotions.length)];
        st.last_focus = Math.floor(30 + Math.random() * 70);
        st.last_hr = Math.floor(60 + Math.random() * 60);
        st.last_updated = new Date();
        await s.save();
        const payload = { ...st.toObject() };
        io.to(room).emit('update_student', payload);
        // recommendation
        const summary = computeSummary(s.students);
        const total = s.students.length;
        const confused = (s.students.filter(x => ['Confused','Frustrated'].includes(x.last_emotion))).length;
        const ratio = confused / (total || 1);
        let recommendation = { level: 'OK', message: 'OK: Class engagement within acceptable range.', suggestion: 'Continue with current approach.' };
        if (ratio > 0.5) recommendation = { level: 'CRITICAL', message: 'CRITICAL: More than 50% of class shows confusion/frustration.', suggestion: 'Pause lecture and run a quick 2-question poll or mini-quiz.' };
        else if (ratio >= 0.2) recommendation = { level: 'ALERT', message: 'ALERT: 20-50% of class showing confusion.', suggestion: 'Try a guided code review or re-explain last topic.' };
        io.to(room).emit('recommendation', recommendation);
      } catch (_) {}
    }, 3000);
    sessionTimers.set(id, timer);
    res.json({ ok: true });
  });

  app.post('/api/sessions/:id/simulation/stop', async (req, res) => {
    const { id } = req.params;
    const t = sessionTimers.get(id);
    if (t) clearInterval(t);
    sessionTimers.delete(id);
    res.json({ ok: true });
  });

  // Create meeting
  app.post('/api/meetings', async (req, res) => {
    try {
      const { hostName } = req.body || {};
      if (!hostName) return res.status(400).json({ error: 'hostName required' });

      const code = nanoid(8);
      const meeting = await Meeting.create({ code, hostName, participants: [{ name: hostName, role: 'teacher' }] });

      // Build join URL from request origin (preferred) or first allowed origin
      const origins = (process.env.FRONTEND_URL || '').split(',').filter(Boolean);
      let origin = req.headers.origin;
      if (!origin || !(origins.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin))) {
        origin = origins[0] || 'http://localhost:5173';
      }
      const joinUrl = `${origin.replace(/\/$/, '')}/meet/join/${code}`;

      res.status(201).json({ code, joinUrl, meetingId: meeting._id });
    } catch (e) {
      res.status(500).json({ error: 'Failed to create meeting' });
    }
  });

  // Get meeting by code
  app.get('/api/meetings/:code', async (req, res) => {
    const { code } = req.params;
    const meeting = await Meeting.findOne({ code });
    if (!meeting) return res.status(404).json({ error: 'Not found' });
    res.json({ code: meeting.code, hostName: meeting.hostName, active: meeting.active });
  });

  // Toggle lock
  app.post('/api/meetings/:code/lock', async (req, res) => {
    const { code } = req.params;
    const { locked } = req.body || {};
    const meeting = await Meeting.findOne({ code });
    if (!meeting) return res.status(404).json({ error: 'Not found' });
    meeting.locked = !!locked;
    await meeting.save();
    io.to(`meeting:${code}`).emit('meeting:locked', { locked: meeting.locked });
    res.json({ locked: meeting.locked });
  });

  // Join meeting
  app.post('/api/meetings/:code/join', async (req, res) => {
    const { code } = req.params;
    const { name, role } = req.body || {};
    if (!name || !role) return res.status(400).json({ error: 'name and role required' });

    const meeting = await Meeting.findOne({ code });
    if (!meeting || !meeting.active) return res.status(404).json({ error: 'Meeting not available' });

    // Add if not already present
    const exists = meeting.participants.find((p) => p.name === name && p.role === role);
    if (!exists) meeting.participants.push({ name, role });
    await meeting.save();

    res.json({ ok: true });
  });

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: FRONTEND_URL, methods: ['GET', 'POST'] },
  });

  function getState(code) {
    if (!meetingState.has(code)) {
      meetingState.set(code, { metrics: new Map(), timers: new Map() });
    }
    return meetingState.get(code);
  }

  io.on('connection', (socket) => {
    // Dashboard session room join
    socket.on('join', ({ sessionId }) => {
      if (!sessionId) return;
      socket.join(`session:${sessionId}`);
    });

    async function admitToMeeting(targetSocket, meeting, code, name, role) {
      const room = `meeting:${code}`;
      targetSocket.join(room);
      targetSocket.data = { code, name, role };
      const socketsInRoom = io.sockets.adapter.rooms.get(room) || new Set();
      const others = [...socketsInRoom].filter((id) => id !== targetSocket.id);
      const peerList = others.map((id) => {
        const s = io.sockets.sockets.get(id);
        const meta = (s && s.data) || {};
        return { id, name: meta.name, role: meta.role };
      });
      io.to(targetSocket.id).emit('webrtc:peers', { peers: peerList });
      others.forEach((id) => {
        const s = io.sockets.sockets.get(targetSocket.id);
        io.to(id).emit('webrtc:peer-joined', { peerId: targetSocket.id, name, role });
      });
      io.to(room).emit('participant:joined', { name, role });
    }

    socket.on('meeting:join', async ({ code, name, role }) => {
      const meeting = await Meeting.findOne({ code });
      if (!meeting || !meeting.active) {
        socket.emit('meeting:error', { message: 'Meeting not found or inactive' });
        return;
      }

      // Lobby check for students
      if (role === 'student' && meeting.locked) {
        await Meeting.updateOne({ code }, { $push: { lobby: { socketId: socket.id, name, role } } });
        io.to(`meeting:${code}`).emit('lobby:update');
        socket.emit('lobby:wait', { message: 'Waiting for host to admit you...' });
        return;
      }

      await admitToMeeting(socket, meeting, code, name, role);

      // Start simulation for students (fallback). Will auto-disable if real metrics are received.
      if (role === 'student') {
        const st = getState(code);
        const timer = setInterval(() => {
          // If real metrics were received recently for this student, skip simulation
          const last = st.metrics.get(name);
          if (last && Date.now() - last.ts < 5000) return;

          const emotions = ['Engaged', 'Confused', 'Frustrated', 'Bored', 'Neutral'];
          const emotion = emotions[Math.floor(Math.random() * emotions.length)];
          const focus = Math.floor(50 + Math.random() * 50); // 50-100
          const hr = Math.floor(60 + Math.random() * 60); // 60-120
          const payload = { name, emotion, focus, hr, ts: Date.now() };

          st.metrics.set(name, payload);
          io.to(room).emit('metrics:update', payload);

          // AI suggestion (aggregate)
          const total = st.metrics.size || 1;
          let confused = 0;
          for (const m of st.metrics.values()) {
            if (m.emotion === 'Confused' || m.emotion === 'Frustrated') confused++;
          }
          const ratio = confused / total;
          let suggestion = { level: 'OK', message: 'Class engagement within acceptable range.', action: 'Continue.' };
          if (ratio > 0.5) suggestion = { level: 'CRITICAL', message: 'More than 50% confused/frustrated.', action: 'Pause and run a quick poll.' };
          else if (ratio >= 0.2) suggestion = { level: 'ALERT', message: '20-50% show confusion.', action: 'Try guided review.' };
          io.to(room).emit('ai:suggestion', suggestion);
        }, 3000);
        getState(code).timers.set(socket.id, timer);
      }
    });

    // WebRTC signaling relays
    // Lobby management from teacher
    socket.on('lobby:admit', async ({ studentSocketId }) => {
      const { code } = socket.data || {};
      if (!code || !studentSocketId) return;
      const meeting = await Meeting.findOne({ code });
      if (!meeting) return;
      meeting.lobby = meeting.lobby.filter((l) => l.socketId !== studentSocketId);
      await meeting.save();
      const target = io.sockets.sockets.get(studentSocketId);
      if (target) {
        const { name, role } = target.data || {};
        await admitToMeeting(target, meeting, code, name, role || 'student');
        io.to(target.id).emit('lobby:admitted');
      }
      io.to(`meeting:${code}`).emit('lobby:update');
    });

    socket.on('lobby:reject', async ({ studentSocketId }) => {
      const { code } = socket.data || {};
      if (!code || !studentSocketId) return;
      const meeting = await Meeting.findOne({ code });
      if (!meeting) return;
      meeting.lobby = meeting.lobby.filter((l) => l.socketId !== studentSocketId);
      await meeting.save();
      const target = io.sockets.sockets.get(studentSocketId);
      if (target) {
        io.to(target.id).emit('lobby:rejected');
      }
      io.to(`meeting:${code}`).emit('lobby:update');
    });

    socket.on('webrtc:offer', ({ to, sdp }) => {
      io.to(to).emit('webrtc:offer', { from: socket.id, sdp });
    });
    socket.on('webrtc:answer', ({ to, sdp }) => {
      io.to(to).emit('webrtc:answer', { from: socket.id, sdp });
    });
    socket.on('webrtc:ice', ({ to, candidate }) => {
      io.to(to).emit('webrtc:ice', { from: socket.id, candidate });
    });

    // Metrics from client (face-api.js)
    socket.on('metrics:client', ({ emotion, focus, hr }) => {
      const { code, name } = socket.data || {};
      if (!code || !name) return;
      const room = `meeting:${code}`;
      const st = getState(code);
      const payload = { name, emotion, focus, hr, ts: Date.now() };
      st.metrics.set(name, payload);
      io.to(room).emit('metrics:update', payload);

      // Update AI suggestion
      const total = st.metrics.size || 1;
      let confused = 0;
      for (const m of st.metrics.values()) {
        if (m.emotion === 'Confused' || m.emotion === 'Frustrated') confused++;
      }
      const ratio = confused / total;
      let suggestion = { level: 'OK', message: 'Class engagement within acceptable range.', action: 'Continue.' };
      if (ratio > 0.5) suggestion = { level: 'CRITICAL', message: 'More than 50% confused/frustrated.', action: 'Pause and run a quick poll.' };
      else if (ratio >= 0.2) suggestion = { level: 'ALERT', message: '20-50% show confusion.', action: 'Try guided review.' };
      io.to(room).emit('ai:suggestion', suggestion);
    });

    socket.on('disconnect', async () => {
      const { code, name, role } = socket.data || {};
      if (code) {
        const room = `meeting:${code}`;
        io.to(room).emit('participant:left', { name, role });
        io.to(room).emit('webrtc:peer-left', { peerId: socket.id });
        const st = getState(code);
        const t = st.timers.get(socket.id);
        if (t) clearInterval(t);
        st.timers.delete(socket.id);
        if (name) st.metrics.delete(name);
        // remove from lobby if present
        await Meeting.updateOne({ code }, { $pull: { lobby: { socketId: socket.id } } });
        io.to(`meeting:${code}`).emit('lobby:update');
      }
    });
  });

  server.listen(PORT, () => {
    console.log(`Server listening on ${PORT}`);
  });

  // centralized JSON parse error handler (body-parser/express.json)
  app.use((err, req, res, next) => {
    // body-parser uses a SyntaxError on invalid JSON
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      console.warn('Invalid JSON received:', {
        url: req.originalUrl,
        method: req.method,
        contentType: req.headers['content-type'],
        rawBody: req.rawBody,
        message: err.message,
      });
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }
    // pass through other errors
    next(err);
  });
}

start().catch((e) => {
  console.error('Failed to start server', e);
  process.exit(1);
});
