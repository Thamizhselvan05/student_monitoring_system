import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import axios from 'axios';
import { Plus, LogOut, MonitorCheck, Clock, Play } from 'lucide-react';
import { Switch } from '@/components/ui/switch';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export const DashboardHome = () => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newSession, setNewSession] = useState({ title: '', is_simulation: true });
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchSessions();
  }, []);

  const fetchSessions = async () => {
    try {
      const response = await axios.get(`${BACKEND_URL}/api/sessions`);
      setSessions(response.data);
    } catch (error) {
      toast.error('Failed to load sessions');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSession = async () => {
    if (!newSession.title.trim()) {
      toast.error('Please enter a session title');
      return;
    }

    setCreating(true);
    try {
      const response = await axios.post(`${BACKEND_URL}/api/sessions`, newSession);
      
      // Seed students if simulation mode
      if (newSession.is_simulation) {
        await axios.post(`${BACKEND_URL}/api/sessions/${response.data.id}/seed`);
        toast.success('Session created with 20 demo students!');
      } else {
        toast.success('Session created!');
      }
      
      setNewSession({ title: '', is_simulation: true });
      setShowCreateForm(false);
      fetchSessions();
    } catch (error) {
      toast.error('Failed to create session');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenSession = (sessionId) => {
    navigate(`/session/${sessionId}`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900">
      {/* Header */}
      <header className="border-b border-slate-700 bg-slate-900/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-teal-500/10 p-2 rounded-lg border border-teal-500/30">
                <MonitorCheck className="w-6 h-6 text-teal-400" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">TeacherSense</h1>
                <p className="text-sm text-slate-400">Welcome, {user?.name}</p>
              </div>
            </div>
            <Button
              data-testid="logout-button"
              onClick={logout}
              variant="outline"
              className="border-slate-600 text-slate-200 hover:bg-slate-800"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-3xl font-bold text-white mb-2">Your Sessions</h2>
              <p className="text-slate-400">Create and manage your monitoring sessions</p>
            </div>
            <Button
              data-testid="create-session-button"
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="bg-teal-600 hover:bg-teal-700"
            >
              <Plus className="w-4 h-4 mr-2" />
              New Session
            </Button>
          </div>

          {/* Create Session Form */}
          {showCreateForm && (
            <Card data-testid="create-session-form" className="mb-6 bg-slate-800/50 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white">Create New Session</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="title" className="text-slate-200">Session Title</Label>
                  <Input
                    data-testid="session-title-input"
                    id="title"
                    placeholder="e.g., Advanced React - Week 5"
                    value={newSession.title}
                    onChange={(e) => setNewSession({ ...newSession, title: e.target.value })}
                    className="bg-slate-700 border-slate-600 text-white"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-slate-200">Demo Mode (with 20 students)</Label>
                    <p className="text-sm text-slate-400">Enable simulation for testing</p>
                  </div>
                  <Switch
                    data-testid="simulation-toggle"
                    checked={newSession.is_simulation}
                    onCheckedChange={(checked) => setNewSession({ ...newSession, is_simulation: checked })}
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    data-testid="create-session-submit"
                    onClick={handleCreateSession}
                    disabled={creating}
                    className="bg-teal-600 hover:bg-teal-700"
                  >
                    {creating ? 'Creating...' : 'Create Session'}
                  </Button>
                  <Button
                    onClick={() => setShowCreateForm(false)}
                    variant="outline"
                    className="border-slate-600 text-slate-200"
                  >
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sessions Grid */}
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-teal-400"></div>
            <p className="text-slate-400 mt-4">Loading sessions...</p>
          </div>
        ) : sessions.length === 0 ? (
          <Card className="bg-slate-800/50 border-slate-700">
            <CardContent className="py-12 text-center">
              <MonitorCheck className="w-16 h-16 text-slate-600 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-white mb-2">No sessions yet</h3>
              <p className="text-slate-400 mb-6">Create your first monitoring session to get started</p>
              <Button
                onClick={() => setShowCreateForm(true)}
                className="bg-teal-600 hover:bg-teal-700"
              >
                <Plus className="w-4 h-4 mr-2" />
                Create First Session
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div data-testid="sessions-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sessions.map((session) => (
              <Card
                key={session.id}
                data-testid={`session-card-${session.id}`}
                className="bg-slate-800/50 border-slate-700 hover:border-teal-500/50 transition-all cursor-pointer group"
                onClick={() => handleOpenSession(session.id)}
              >
                <CardHeader>
                  <CardTitle className="text-white group-hover:text-teal-400 transition-colors">
                    {session.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2 text-slate-400 text-sm">
                    <Clock className="w-4 h-4" />
                    <span>Started {new Date(session.started_at).toLocaleDateString()}</span>
                  </div>
                  {session.is_simulation && (
                    <div className="flex items-center gap-2 text-teal-400 text-sm">
                      <Play className="w-4 h-4" />
                      <span>Demo Mode</span>
                    </div>
                  )}
                  <Button
                    data-testid={`open-session-${session.id}`}
                    className="w-full bg-teal-600 hover:bg-teal-700 mt-4"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenSession(session.id);
                    }}
                  >
                    Open Session
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
