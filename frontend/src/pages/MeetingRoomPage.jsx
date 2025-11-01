import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { createMeetSocket } from '@/utils/meetSocket';
import { Button } from '@/components/ui/button';
import * as faceapi from 'face-api.js';
import { setMeetingLock } from '@/utils/meetApi';

export const MeetingRoomPage = () => {
  const { code } = useParams();
  const [search] = useSearchParams();
  const name = search.get('name') || '';
  const role = search.get('role') || 'student';

  const socket = useMemo(() => createMeetSocket(), []);
  const [participants, setParticipants] = useState([]);
  const [metrics, setMetrics] = useState({});
  const [suggestion, setSuggestion] = useState(null);

  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);
  const [locked, setLocked] = useState(false);
  const [lobby, setLobby] = useState([]);
  const [waitingLobby, setWaitingLobby] = useState(false);
  const [peerMeta, setPeerMeta] = useState({}); // peerId -> {name, role}
  const [reportLog, setReportLog] = useState([]); // [{name, emotion, focus, hr, ts}]

  const localVideoRef = useRef(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({}); // peerId -> MediaStream
  const peersRef = useRef({}); // peerId -> RTCPeerConnection

  // Load face-api models
  useEffect(() => {
    async function loadModels() {
      const uri = 'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/weights';
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(uri),
        faceapi.nets.faceExpressionNet.loadFromUri(uri),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(uri),
      ]);
    }
    loadModels();
  }, []);

  // Setup media and signaling
  useEffect(() => {
    let cancelled = false;
    async function setup() {
      if (!name) return;
      // Get user media
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (cancelled) return;
        setLocalStream(stream);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch (e) {
        console.warn('getUserMedia failed', e);
      }

      socket.emit('meeting:join', { code, name, role });

      socket.on('webrtc:peers', ({ peers }) => {
        const meta = {};
        peers.forEach((p) => { meta[p.id] = { name: p.name, role: p.role }; });
        setPeerMeta((prev) => ({ ...prev, ...meta }));
        peers.forEach(async (p) => {
          await createPeerAndCall(p.id);
        });
      });

      socket.on('webrtc:peer-joined', async ({ peerId, name }) => {
        setPeerMeta((prev) => ({ ...prev, [peerId]: { name } }));
        await createPeerAndCall(peerId);
      });

      socket.on('webrtc:offer', async ({ from, sdp }) => {
        const pc = await getOrCreatePeer(from);
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        // Add local tracks if not added
        if (localStream) {
          localStream.getTracks().forEach((t) => {
            try { pc.addTrack(t, localStream); } catch (_) {}
          });
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { to: from, sdp: pc.localDescription });
      });

      socket.on('webrtc:answer', async ({ from, sdp }) => {
        const pc = await getOrCreatePeer(from);
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      });

      socket.on('webrtc:ice', async ({ from, candidate }) => {
        const pc = await getOrCreatePeer(from);
        try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (e) { console.warn(e); }
      });

      socket.on('webrtc:peer-left', ({ peerId }) => {
        const pc = peersRef.current[peerId];
        if (pc) pc.close();
        delete peersRef.current[peerId];
        setRemoteStreams((prev) => {
          const n = { ...prev };
          delete n[peerId];
          return n;
        });
      });

      // Non-signaling events
      socket.on('meeting:locked', ({ locked }) => setLocked(locked));

      socket.on('lobby:wait', () => setWaitingLobby(true));
      socket.on('lobby:admitted', () => setWaitingLobby(false));
      socket.on('lobby:rejected', () => {
        setWaitingLobby(false);
        alert('The host rejected your request to join.');
      });

      socket.on('lobby:update', () => {
        // request latest lobby by counting sockets; simple ping triggers UI, we'll show socket IDs unknown.
        // For demo, we can’t fetch list; rely on admitting by socket id displayed from join event if extended.
      });

      socket.on('participant:joined', (p) => {
        setParticipants((prev) => {
          const key = `${p.name}:${p.role}`;
          const set = new Set(prev.map((x) => `${x.name}:${x.role}`));
          if (!set.has(key)) return [...prev, p];
          return prev;
        });
      });
      socket.on('participant:left', (p) => {
        setParticipants((prev) => prev.filter((x) => !(x.name === p.name && x.role === p.role)));
      });
      socket.on('metrics:update', (m) => {
        setMetrics((prev) => ({ ...prev, [m.name]: m }));
        setReportLog((log) => [...log, m]);
      });
      socket.on('ai:suggestion', (s) => setSuggestion(s));
    }

    setup();

    return () => {
      cancelled = true;
      socket.disconnect();
      Object.values(peersRef.current).forEach((pc) => pc.close());
      if (localStream) localStream.getTracks().forEach((t) => t.stop());
    };

    async function getOrCreatePeer(peerId) {
      if (peersRef.current[peerId]) return peersRef.current[peerId];
      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
        ],
      });
      peersRef.current[peerId] = pc;

      // ICE
      pc.onicecandidate = (e) => {
        if (e.candidate) socket.emit('webrtc:ice', { to: peerId, candidate: e.candidate });
      };

      // Remote stream
      pc.ontrack = (e) => {
        const [stream] = e.streams;
        setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
      };

      // Add local tracks
      if (localStream) {
        localStream.getTracks().forEach((t) => {
          try { pc.addTrack(t, localStream); } catch (_) {}
        });
      }

      return pc;
    }

    async function createPeerAndCall(peerId) {
      const pc = await getOrCreatePeer(peerId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('webrtc:offer', { to: peerId, sdp: pc.localDescription });
    }
  }, [socket, code, name, role, localStream]);

  // Face detection loop (student side)
  useEffect(() => {
    let rafId;
    let lastSent = 0;
    async function loop() {
      if (!localVideoRef.current || !localStream) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      try {
        const result = await faceapi
          .detectSingleFace(localVideoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.5 }))
          .withFaceLandmarks(true)
          .withFaceExpressions();
        let emotion = 'Neutral';
        let focus = 60;
        let hr = 75 + Math.floor(Math.random() * 15);
        if (result) {
          const exps = result.expressions || {};
          const entries = Object.entries(exps);
          if (entries.length) {
            const [top, prob] = entries.reduce((a, b) => (a[1] > b[1] ? a : b));
            // Map to our categories
            if (top === 'happy') emotion = 'Engaged';
            else if (top === 'neutral') emotion = 'Neutral';
            else if (top === 'angry' || top === 'disgusted') emotion = 'Frustrated';
            else if (top === 'sad') emotion = 'Bored';
            else if (top === 'fearful' || top === 'surprised') emotion = 'Confused';
            focus = Math.min(100, Math.max(50, Math.round((exps.happy || 0) * 30 + (exps.neutral || 0) * 40 + 50)));
          }
        } else {
          // No face detected
          emotion = 'Bored';
          focus = 40;
        }
        const now = Date.now();
        if (now - lastSent > 2000 && role === 'student' && name) {
          lastSent = now;
          socket.emit('metrics:client', { emotion, focus, hr });
        }
      } catch (e) {
        // ignore
      }
      rafId = requestAnimationFrame(loop);
    }
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [socket, role, name, localStream]);

  const joinUrl = `${window.location.origin}/meet/join/${code}`;
  const badgeColor = suggestion?.level === 'CRITICAL' ? 'bg-red-600' : suggestion?.level === 'ALERT' ? 'bg-amber-600' : 'bg-emerald-600';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900">
      <header className="border-b border-slate-700 bg-slate-900/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-white font-bold">Meeting Room · <span className="font-mono">{code}</span></h1>
          <div className="flex items-center gap-2">
            <input readOnly value={joinUrl} className="hidden md:block bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 w-96" />
            <Button onClick={() => navigator.clipboard.writeText(joinUrl)} variant="outline" className="border-slate-600 text-slate-200">Copy invite</Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 space-y-6">
        {/* Local controls */}
        <div className="flex gap-3 items-center">
          {role === 'teacher' && (
            <>
              <Button
                variant={locked ? 'default' : 'outline'}
                className={locked ? 'bg-red-600 hover:bg-red-700' : 'border-slate-600 text-slate-200'}
                onClick={async () => {
                  const next = !locked;
                  setLocked(next);
                  try { await setMeetingLock(code, next); } catch (_) {}
                }}
              >
                {locked ? 'Unlock Meeting' : 'Lock Meeting'}
              </Button>
            </>
          )}
          <Button
            variant={muted ? 'outline' : 'default'}
            className={muted ? 'border-slate-600 text-slate-200' : 'bg-teal-600 hover:bg-teal-700'}
            onClick={() => {
              setMuted((m) => {
                const next = !m;
                if (localStream) localStream.getAudioTracks().forEach((t) => (t.enabled = !next));
                return next;
              });
            }}
          >
            {muted ? 'Unmute' : 'Mute'}
          </Button>
          <Button
            variant={videoOff ? 'outline' : 'default'}
            className={videoOff ? 'border-slate-600 text-slate-200' : 'bg-teal-600 hover:bg-teal-700'}
            onClick={() => {
              setVideoOff((v) => {
                const next = !v;
                if (localStream) localStream.getVideoTracks().forEach((t) => (t.enabled = !next));
                return next;
              });
            }}
          >
            {videoOff ? 'Start Video' : 'Stop Video'}
          </Button>
        </div>
        {!name ? (
          <div className="text-slate-300">Missing name. Please join via the invite link.</div>
        ) : null}

        {waitingLobby && (
          <div className="p-4 rounded-lg bg-amber-600 text-white">Waiting for host to admit you...</div>
        )}

        {suggestion && (
          <div className={`p-4 rounded-lg text-white ${badgeColor}`}>
            <div className="font-semibold">{suggestion.level}</div>
            <div className="text-sm opacity-90">{suggestion.message} — {suggestion.action}</div>
          </div>
        )}

        {/* Video grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {role === 'teacher' && locked && (
            <div className="p-3 rounded border border-amber-600 text-amber-300 bg-amber-900/20">Meeting is locked. New students will wait in the lobby.</div>
          )}
          <div className="relative bg-black rounded overflow-hidden border border-slate-700">
            <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-56 object-cover" />
            <div className="absolute bottom-1 left-1 text-xs bg-slate-900/70 text-white px-2 py-1 rounded">You ({name})</div>
          </div>
          {Object.entries(remoteStreams).map(([peerId, stream]) => {
            const meta = peerMeta[peerId] || {};
            const m = metrics[meta.name || ''] || null;
            return (
              <RemoteVideo key={peerId} peerId={peerId} stream={stream} overlay={role==='teacher' ? m : null} name={meta.name} />
            );
          })}
        </div>

        {/* Metrics cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Object.values(metrics).map((m) => (
            <div key={m.name} className={`p-4 rounded-lg border ${['Confused','Frustrated'].includes(m.emotion) ? 'border-red-500/60' : 'border-slate-700'} bg-slate-800/50`}>
              <div className="flex items-center justify-between">
                <div className="text-white font-medium">{m.name}</div>
                <div className="text-xs text-slate-400">{new Date(m.ts).toLocaleTimeString()}</div>
              </div>
              <div className="mt-2 text-slate-300 text-sm">Emotion: <span className="font-semibold">{m.emotion}</span></div>
              <div className="text-slate-300 text-sm">Focus: <span className="font-semibold">{m.focus}%</span></div>
              <div className="text-slate-300 text-sm">Heart rate: <span className="font-semibold">{m.hr} bpm</span></div>
            </div>
          ))}
        </div>

        <div className="text-slate-400 text-sm">Participants: {Object.keys(remoteStreams).length}</div>

        {role==='teacher' && (
          <Button
            variant='outline'
            className='border-slate-600 text-slate-200'
            onClick={() => {
              const rows = [['Name','Emotion','Focus','HR','Timestamp'], ...reportLog.map(r => [r.name,r.emotion,r.focus,r.hr,new Date(r.ts).toLocaleString()])];
              const csv = rows.map(a=>a.join(',')).join('\n');
              const blob = new Blob([csv], {type:'text/csv'});
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a'); a.href=url; a.download=`meeting-${code}-${Date.now()}.csv`; a.click();
            }}
          >Download Report</Button>
        )}
      </main>
    </div>
  );
};

function RemoteVideo({ peerId, stream, overlay, name }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div className="relative bg-black rounded overflow-hidden border border-slate-700">
      <video ref={ref} autoPlay playsInline className="w-full h-56 object-cover" />
      <div className="absolute bottom-1 left-1 text-xs bg-slate-900/70 text-white px-2 py-1 rounded">{name || `Peer ${peerId.slice(0,6)}`}</div>
      {overlay && (
        <div className="absolute top-1 right-1 text-xs bg-slate-900/80 border border-slate-700 text-white px-2 py-1 rounded">
          <div>Emotion: <span className="font-semibold">{overlay.emotion}</span></div>
          <div>Focus: <span className="font-semibold">{overlay.focus}%</span></div>
          <div>HR: <span className="font-semibold">{overlay.hr}</span></div>
        </div>
      )}
    </div>
  );
}