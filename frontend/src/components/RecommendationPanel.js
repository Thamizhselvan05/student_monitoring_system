import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, AlertCircle, CheckCircle, Lightbulb } from 'lucide-react';

const LEVEL_CONFIG = {
  CRITICAL: {
    icon: AlertTriangle,
    color: 'bg-red-500/10 border-red-500/50 text-red-400',
    badgeColor: 'bg-red-500 text-white',
    iconColor: 'text-red-400'
  },
  ALERT: {
    icon: AlertCircle,
    color: 'bg-orange-500/10 border-orange-500/50 text-orange-400',
    badgeColor: 'bg-orange-500 text-white',
    iconColor: 'text-orange-400'
  },
  OK: {
    icon: CheckCircle,
    color: 'bg-green-500/10 border-green-500/50 text-green-400',
    badgeColor: 'bg-green-500 text-white',
    iconColor: 'text-green-400'
  }
};

export const RecommendationPanel = ({ recommendation }) => {
  if (!recommendation) {
    return (
      <Card data-testid="recommendation-panel" className="bg-slate-800/50 border-slate-700">
        <CardHeader>
          <CardTitle className="text-white">AI Adaptive Feedback</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-slate-400">Waiting for student data...</p>
        </CardContent>
      </Card>
    );
  }

  const config = LEVEL_CONFIG[recommendation.level] || LEVEL_CONFIG.OK;
  const Icon = config.icon;

  return (
    <Card data-testid="recommendation-panel" className="bg-slate-800/50 border-slate-700">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-white">AI Adaptive Feedback</CardTitle>
        <Badge data-testid="recommendation-level" className={config.badgeColor}>
          {recommendation.level}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert className={config.color}>
          <Icon className={`h-5 w-5 ${config.iconColor}`} />
          <AlertDescription data-testid="recommendation-message" className="ml-2">
            {recommendation.message}
          </AlertDescription>
        </Alert>

        {recommendation.suggestion && (
          <div className="flex gap-3 p-3 rounded-lg bg-slate-700/50 border border-slate-600">
            <Lightbulb className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-white mb-1">Suggested Action</h4>
              <p data-testid="recommendation-suggestion" className="text-sm text-slate-300">
                {recommendation.suggestion}
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
