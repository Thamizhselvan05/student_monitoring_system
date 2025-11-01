import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext.jsx';
import { KpiCard } from '@/components/KpiCard.jsx';
import { SentimentChart } from '@/components/SentimentChart.jsx';
import { StudentCard } from '@/components/StudentCard.jsx';
import { RecommendationPanel } from '@/components/RecommendationPanel.jsx';
import { TopControls } from '@/components/TopControls.jsx';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import axios from 'axios';
import { initSocket } from '@/utils/socket';
import { ArrowLeft, MonitorCheck, Users } from 'lucide-react';
import { BACKEND_URL } from '@/config/env';

export const SessionView = () => {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [session, setSession] = useState(null);
  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState(null);
  const [recommendation, setRecommendation] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    fetchSessionData();
    const socketInstance = initSocket();
    setSocket(socketInstance);

    socketInstance.emit('join', { sessionId });

    socketInstance.on('update_student', (updatedStudent) => {
      setStudents((prev) => {
        const index = prev.findIndex((s) => s.id === updatedStudent.id);
        if (index >= 0) {
          const newStudents = [...prev];
          newStudents[index] = updatedStudent;
          return newStudents;
        }
        return [...prev, updatedStudent];
      });
    });

    socketInstance.on('recommendation', (rec) => {
      setRecommendation(rec);
    });

    return () => {
      if (socketInstance) {
        socketInstance.off('update_student');
        socketInstance.off('recommendation');
      }
    };
  }, [sessionId]);

  useEffect(() => {
    if (students.length > 0) {
      fetchSummary();
      computeInitialRecommendation();
    }
  }, [students]);

  const computeInitialRecommendation = () => {
    const total = students.length || 1;
    const countCF = students.filter(s => ['Confused', 'Frustrated'].includes(s.last_emotion)).length;
    const ratio = countCF / total;
    
    let rec;
    if (ratio > 0.5) {
      rec = {
        level: 'CRITICAL',
        message: 'CRITICAL: More than 50% of class shows confusion/frustration.',
        suggestion: 'Pause lecture and run a quick 2-question poll or mini-quiz.'
      };
    } else if (ratio >= 0.2) {
      rec = {
        level: 'ALERT',
        message: 'ALERT: 20-50% of class showing confusion.',
        suggestion: 'Try a guided code review or re-explain last topic.'
      };
    } else {
      rec = {
        level: 'OK',
        message: 'OK: Class engagement within acceptable range.',
        suggestion: 'Continue with current approach.'
      };
    }
    setRecommendation(rec);
  };

  const fetchSessionData = async () => {
    try {
      const [sessionRes, studentsRes] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/sessions/${sessionId}`),
        axios.get(`${BACKEND_URL}/api/sessions/${sessionId}/students`)
      ]);
      setSession(sessionRes.data);
      setStudents(studentsRes.data);
      await fetchSummary();
    } catch (error) {
      toast.error('Failed to load session');
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const fetchSummary = async () => {
    try {
      const response = await axios.get(`${BACKEND_URL}/api/sessions/${sessionId}/summary`);
      setSummary(response.data);
    } catch (error) {
      console.error('Failed to fetch summary:', error);
    }
  };

  const handleStartSimulation = async () => {
    try {
      await axios.post(`${BACKEND_URL}/api/sessions/${sessionId}/simulation/start`);
      setIsSimulating(true);
      toast.success('Simulation started');
    } catch (error) {
      toast.error('Failed to start simulation');
    }
  };

  const handleStopSimulation = async () => {
    try {
      await axios.post(`${BACKEND_URL}/api/sessions/${sessionId}/simulation/stop`);
      setIsSimulating(false);
      toast.success('Simulation stopped');
    } catch (error) {
      toast.error('Failed to stop simulation');
    }
  };

  const handleExport = () => {
    const csvContent = [
      ['Name', 'Emotion', 'Focus', 'Heart Rate', 'Last Updated'],
      ...students.map((s) => [
        s.name,
        s.last_emotion,
        s.last_focus,
        s.last_hr,
        new Date(s.last_updated).toLocaleString()
      ])
    ]
      .map((row) => row.join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `session-${sessionId}-${Date.now()}.csv`;
    a.click();
    toast.success('Data exported');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-teal-400"></div>
          <p className="text-slate-400 mt-4">Loading session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900">
      {/* Header */}
      <header className="border-b border-slate-700 bg-slate-900/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                data-testid="back-button"
                onClick={() => navigate('/dashboard')}
                variant="ghost"
                className="text-slate-400 hover:text-white"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div className="flex items-center gap-3">
                <div className="bg-teal-500/10 p-2 rounded-lg border border-teal-500/30">
                  <MonitorCheck className="w-6 h-6 text-teal-400" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-white">{session?.title}</h1>
                  <div className="flex items-center gap-2 text-sm text-slate-400">
                    <Users className="w-4 h-4" />
                    <span>{students.length} students</span>
                  </div>
                </div>
              </div>
            </div>
            <TopControls
              isSimulating={isSimulating}
              onStartSimulation={handleStartSimulation}
              onStopSimulation={handleStopSimulation}
              onExport={handleExport}
              disabled={students.length === 0}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-6">
        {students.length === 0 ? (
          <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-12 text-center">
            <Users className="w-16 h-16 text-slate-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-white mb-2">No students in this session</h3>
            <p className="text-slate-400">Students will appear here once they join</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* KPIs */}
            <div data-testid="kpi-section" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard
                title="Overall Engagement"
                value={summary?.overall_engagement || 0}
                suffix="%"
              />
              <KpiCard
                title="Students Needing Attention"
                value={summary?.students_needing_attention || 0}
              />
              <KpiCard
                title="Average Focus"
                value={summary?.avg_focus || 0}
                suffix="%"
              />
              <KpiCard
                title="Average Heart Rate"
                value={summary?.avg_hr || 0}
                suffix="bpm"
              />
            </div>

            {/* Charts and Recommendations */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <SentimentChart data={summary?.sentiment_distribution || {}} />
              <RecommendationPanel recommendation={recommendation} />
            </div>

            {/* Students Grid */}
            <div>
              <h2 className="text-2xl font-bold text-white mb-4">Student Monitor</h2>
              <div data-testid="students-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {students.map((student) => (
                  <StudentCard key={student.id} student={student} />
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};