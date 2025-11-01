import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getMeeting, joinMeeting } from '@/utils/meetApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export const JoinMeetingPage = () => {
  const { code } = useParams();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [meeting, setMeeting] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await getMeeting(code);
        setMeeting(data);
      } catch (_) {
        setMeeting(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [code]);

  const onJoin = async () => {
    if (!name.trim()) return;
    await joinMeeting(code, { name: name.trim(), role: 'student' });
    navigate(`/meet/room/${code}?role=student&name=${encodeURIComponent(name.trim())}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-slate-200">Loading...</div>
    );
  }

  if (!meeting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-slate-200">Meeting not found</div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4 bg-slate-800/50 border border-slate-700 p-6 rounded-xl">
        <h1 className="text-2xl font-bold text-white">Join Meeting</h1>
        <p className="text-slate-400 text-sm">Code: <span className="font-mono">{code}</span></p>
        <div className="space-y-2">
          <label className="text-slate-300 text-sm">Your name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Alex" className="bg-slate-700 border-slate-600 text-white" />
        </div>
        <Button onClick={onJoin} className="w-full bg-teal-600 hover:bg-teal-700">Join as Student</Button>
      </div>
    </div>
  );
};