import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext.jsx';
import { LoginPage } from '@/pages/LoginPage.jsx';
import { RegisterPage } from '@/pages/RegisterPage.jsx';
import { DashboardHome } from '@/pages/DashboardHome.jsx';
import { SessionView } from '@/pages/SessionView.jsx';
import { CreateMeetingPage } from '@/pages/CreateMeetingPage.jsx';
import { JoinMeetingPage } from '@/pages/JoinMeetingPage.jsx';
import { MeetingRoomPage } from '@/pages/MeetingRoomPage';
import { StudentJoinLinkPage } from '@/pages/StudentJoinLinkPage';
import { Toaster } from 'sonner';
import '@/App.css';

const ProtectedRoute = ({ children }) => {
  const { token, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-teal-400"></div>
        </div>
      </div>
    );
  }

  return token ? children : <Navigate to="/" replace />;
};

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Meeting routes (no auth required) */}
          <Route path="/meet/create" element={<CreateMeetingPage />} />
          <Route path="/meet/join/:code" element={<JoinMeetingPage />} />
          <Route path="/meet/room/:code" element={<MeetingRoomPage />} />
          <Route path="/student/join" element={<StudentJoinLinkPage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardHome />
              </ProtectedRoute>
            }
          />
          <Route
            path="/session/:sessionId"
            element={
              <ProtectedRoute>
                <SessionView />
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-right" theme="dark" richColors />
    </AuthProvider>
  );
}

export default App;
