import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext.jsx';
import { AuthForm } from '@/components/AuthForm.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import axios from 'axios';
import { MonitorCheck } from 'lucide-react';
import { BACKEND_URL } from '@/config/env';

export const RegisterPage = () => {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleRegister = async (formData) => {
    setLoading(true);
    try {
      const response = await axios.post(`${BACKEND_URL}/api/auth/register`, {
        name: formData.name,
        email: formData.email,
        password: formData.password,
        role: formData.role,
      });
      login(response.data.token, response.data.user);
      toast.success('Account created successfully!');
      if (response.data.user.role === 'admin') navigate('/meet/create');
      else navigate('/student/join');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center mb-4">
            <div className="bg-teal-500/10 p-4 rounded-2xl border border-teal-500/30">
              <MonitorCheck className="w-12 h-12 text-teal-400" />
            </div>
          </div>
          <h1 className="text-4xl font-bold text-white mb-2">TeacherSense</h1>
          <p className="text-slate-400">Real-Time Student Monitoring Dashboard</p>
        </div>

        <Card data-testid="register-card" className="bg-slate-800/50 border-slate-700 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-2xl text-white">Create Account</CardTitle>
            <CardDescription className="text-slate-400">
              Sign up as a teacher to get started
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AuthForm mode="register" onSubmit={handleRegister} loading={loading} />
            <div className="mt-4 text-center text-sm">
              <span className="text-slate-400">Already have an account? </span>
              <Link data-testid="login-link" to="/" className="text-teal-400 hover:text-teal-300 font-semibold">
                Sign in
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};