import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowUp, ArrowDown, Minus } from 'lucide-react';

export const KpiCard = ({ title, value, delta, suffix = '' }) => {
  const getDeltaIcon = () => {
    if (delta > 0) return <ArrowUp className="w-4 h-4 text-green-400" />;
    if (delta < 0) return <ArrowDown className="w-4 h-4 text-red-400" />;
    return <Minus className="w-4 h-4 text-gray-400" />;
  };

  const getDeltaColor = () => {
    if (delta > 0) return 'text-green-400';
    if (delta < 0) return 'text-red-400';
    return 'text-gray-400';
  };

  return (
    <Card data-testid={`kpi-card-${title.toLowerCase().replace(/\s+/g, '-')}`} className="bg-slate-800/50 border-slate-700">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-slate-400">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-end justify-between">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-white">{value}</span>
            <span className="text-sm text-slate-400">{suffix}</span>
          </div>
          {delta !== undefined && (
            <div className={`flex items-center gap-1 ${getDeltaColor()}`}>
              {getDeltaIcon()}
              <span className="text-sm font-medium">{Math.abs(delta)}</span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
