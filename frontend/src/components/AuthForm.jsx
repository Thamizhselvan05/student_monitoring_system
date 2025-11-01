import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

export const AuthForm = ({ mode, onSubmit, loading }) => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'admin',
  });

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (mode === 'register' && !formData.name) {
      toast.error('Please enter your name');
      return;
    }
    if (!formData.email || !formData.password) {
      toast.error('Please fill in all fields');
      return;
    }
    onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" data-testid="auth-form">
      {/* Role select for both login and register */}
      <div className="space-y-2">
        <Label htmlFor="role">I am</Label>
        <select
          id="role"
          name="role"
          value={formData.role}
          onChange={handleChange}
          className="w-full rounded border border-slate-700 bg-slate-800 text-white px-3 py-2"
        >
          <option value="admin">Teacher / Admin</option>
          <option value="student">Student</option>
        </select>
      </div>
      {mode === 'register' && (
        <div className="space-y-2">
          <Label htmlFor="name">Name</Label>
          <Input
            data-testid="auth-name-input"
            id="name"
            name="name"
            type="text"
            placeholder="John Doe"
            value={formData.name}
            onChange={handleChange}
            required={mode === 'register'}
          />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          data-testid="auth-email-input"
          id="email"
          name="email"
          type="email"
          placeholder="teacher@school.com"
          value={formData.email}
          onChange={handleChange}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input
          data-testid="auth-password-input"
          id="password"
          name="password"
          type="password"
          placeholder="••••••••"
          value={formData.password}
          onChange={handleChange}
          required
        />
      </div>
      <Button
        data-testid="auth-submit-button"
        type="submit"
        className="w-full"
        disabled={loading}
      >
        {loading ? 'Please wait...' : mode === 'login' ? 'Login' : 'Create Account'}
      </Button>
    </form>
  );
};
