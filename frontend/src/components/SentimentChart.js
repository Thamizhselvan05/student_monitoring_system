import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const EMOTION_COLORS = {
  Engaged: '#10b981',
  Neutral: '#64748b',
  Bored: '#f59e0b',
  Confused: '#ef4444',
  Frustrated: '#dc2626'
};

export const SentimentChart = ({ data }) => {
  const chartData = Object.entries(data).map(([name, value]) => ({
    name,
    value,
    color: EMOTION_COLORS[name] || '#64748b'
  }));

  return (
    <Card data-testid="sentiment-chart" className="bg-slate-800/50 border-slate-700">
      <CardHeader>
        <CardTitle className="text-white">Sentiment Distribution</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={280}>
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              labelLine={false}
              label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              outerRadius={80}
              fill="#8884d8"
              dataKey="value"
            >
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: '#1e293b',
                border: '1px solid #334155',
                borderRadius: '8px',
                color: '#fff'
              }}
            />
            <Legend
              wrapperStyle={{ color: '#94a3b8' }}
              iconType="circle"
            />
          </PieChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
};
