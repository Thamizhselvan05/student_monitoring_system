import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { getMeeting, joinMeeting } from '@/utils/meetApi';

export const StudentJoinLinkPage = () => {
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const extractCode = (txt) => {
    const raw = (txt || '').trim();
    if (!raw) return '';
    try {
      const url = new URL(raw);
      const parts = url.pathname.split('/');
      const idx = parts.indexOf('join');
      if (idx >= 0 && parts[idx + 1]) return parts[idx + 1];
      const roomIdx = parts.indexOf('room');
      if (roomIdx >= 0 && parts[roomIdx + 1]) return parts[roomIdx + 1];
    } catch (_) {
      // not a URL; maybe just the code
    }
    return raw.replace(/^\//, '').replace(/^meet\/join\//, '');
  };

  const go = async () => {
    setError('');
    const code = extractCode(link);
    const studentName = name.trim();
    if (!code || !studentName) {
      setError('Enter your name and a valid invite link or code.');
      return;
    }
    try {
      // Validate meeting exists and register student
      await getMeeting(code);
      await joinMeeting(code, { name: studentName, role: 'student' });
      navigate(`/meet/room/${code}?role=student&name=${encodeURIComponent(studentName)}`);
    } catch (e) {
      setError('Invalid or expired link.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4 bg-slate-800/50 border border-slate-700 p-6 rounded-xl">
        <h1 className="text-2xl font-bold text-white">Join a Class</h1>
        {error && <div className="p-2 rounded bg-red-600 text-white text-sm">{error}</div>}
        <div className="space-y-2">
          <label className="text-slate-300 text-sm">Your name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Alex" className="bg-slate-700 border-slate-600 text-white" />
        </div>
        <div className="space-y-2">
          <label className="text-slate-300 text-sm">Paste invite link or code</label>
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste link or code here" className="bg-slate-700 border-slate-600 text-white" />
        </div>
        <Button onClick={go} className="w-full bg-teal-600 hover:bg-teal-700">Join Meeting</Button>
      </div>
    </div>
  );
};
