import React from 'react';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { User, Heart, Focus } from 'lucide-react';

const EMOTION_COLORS = {
  Engaged: 'bg-green-500/20 text-green-400 border-green-500/50',
  Neutral: 'bg-slate-500/20 text-slate-400 border-slate-500/50',
  Bored: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50',
  Confused: 'bg-orange-500/20 text-orange-400 border-orange-500/50',
  Frustrated: 'bg-red-500/20 text-red-400 border-red-500/50'
};

export const StudentCard = ({ student }) => {
  const needsAttention =
    ['Confused', 'Frustrated'].includes(student.last_emotion) ||
    student.last_focus < 40;

  const getInitials = (name) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase();
  };

  return (
    <Card
      data-testid={`student-card-${student.id}`}
      className={`bg-slate-800/50 border-slate-700 transition-all hover:scale-105 ${
        needsAttention ? 'ring-2 ring-red-500/50 shadow-lg shadow-red-500/20' : ''
      }`}
    >
      <div className="p-4 space-y-3">
        <div className="flex items-start gap-3">
          <Avatar className="w-12 h-12">
            <AvatarImage src={student.avatar_url} alt={student.name} />
            <AvatarFallback className="bg-slate-700 text-slate-200">
              <User className="w-6 h-6" />
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-white truncate" data-testid="student-name">
              {student.name}
            </h3>
            <Badge
              data-testid="student-emotion"
              className={`mt-1 ${EMOTION_COLORS[student.last_emotion] || EMOTION_COLORS.Neutral}`}
              variant="outline"
            >
              {student.last_emotion}
            </Badge>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-slate-400">
              <Focus className="w-4 h-4" />
              <span>Focus</span>
            </div>
            <span
              data-testid="student-focus"
              className={`font-semibold ${
                student.last_focus < 40 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {student.last_focus}%
            </span>
          </div>

          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-slate-400">
              <Heart className="w-4 h-4" />
              <span>Heart Rate</span>
            </div>
            <span data-testid="student-hr" className="font-semibold text-slate-200">
              {student.last_hr} bpm
            </span>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-700">
          <p className="text-xs text-slate-500">
            Updated {new Date(student.last_updated).toLocaleTimeString()}
          </p>
        </div>
      </div>
    </Card>
  );
};
