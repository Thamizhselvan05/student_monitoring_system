import React, { useState } from 'react';
import { createMeeting } from '@/utils/meetApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export const CreateMeetingPage = () => {
  const [hostName, setHostName] = useState('');
  const [creating, setCreating] = useState(false);
  const [result, setResult] = useState(null);

  const onCreate = async () => {
    if (!hostName.trim()) return;
    setCreating(true);
    try {
      const data = await createMeeting(hostName.trim());
      setResult(data);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4 bg-slate-800/50 border border-slate-700 p-6 rounded-xl">
        <h1 className="text-2xl font-bold text-white">Create a Meeting</h1>
        <div className="space-y-2">
          <label className="text-slate-300 text-sm">Your name</label>
          <Input value={hostName} onChange={(e) => setHostName(e.target.value)} placeholder="e.g., Prof. Lee" className="bg-slate-700 border-slate-600 text-white" />
        </div>
        <Button onClick={onCreate} disabled={creating} className="w-full bg-teal-600 hover:bg-teal-700">
          {creating ? 'Creating...' : 'Create Meeting'}
        </Button>
        {result && (
          <div className="mt-4 p-3 bg-slate-900/60 border border-slate-700 rounded-lg text-slate-200">
            <p className="text-sm mb-2">Share this link with students:</p>
            <div className="flex items-center gap-2">
              <input readOnly value={result.joinUrl} className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs" />
              <Button onClick={() => navigator.clipboard.writeText(result.joinUrl)} variant="outline" className="border-slate-600 text-slate-200">Copy</Button>
            </div>
            <a href={`/meet/room/${result.code}?role=teacher&name=${encodeURIComponent(hostName)}`} className="mt-3 inline-block text-teal-400 hover:text-teal-300 text-sm">Enter meeting room →</a>
          </div>
        )}
      </div>
    </div>
  );
};