import mongoose from 'mongoose';

let status = 'disconnected';
let lastError = null;

export async function connectDb(uri) {
  if (!uri) throw new Error('MONGO_URI is required');

  // Attach listeners once
  const conn = mongoose.connection;
  if (!conn._hasStatusListeners) {
    conn.on('connected', () => { status = 'connected'; lastError = null; console.log('MongoDB connected successfully'); });
    conn.on('error', (err) => { status = 'error'; lastError = err?.message || String(err); console.error('MongoDB connection error:', lastError); });
    conn.on('disconnected', () => { status = 'disconnected'; console.warn('MongoDB disconnected'); });
    conn._hasStatusListeners = true;
  }

  if (conn.readyState === 1) {
    status = 'connected';
    return conn;
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
  });
  status = 'connected';
  return mongoose.connection;
}

export function dbStatus() {
  return {
    status,
    readyState: mongoose.connection.readyState, // 0=disconnected,1=connected,2=connecting,3=disconnecting
    lastError,
  };
}
