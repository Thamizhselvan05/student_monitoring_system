import React from 'react';
import { Button } from '@/components/ui/button';
import { Play, Square, RefreshCw, Download } from 'lucide-react';

export const TopControls = ({
  isSimulating,
  onStartSimulation,
  onStopSimulation,
  onExport,
  disabled = false
}) => {
  return (
    <div className="flex flex-wrap gap-3">
      {!isSimulating ? (
        <Button
          data-testid="start-simulation-button"
          onClick={onStartSimulation}
          disabled={disabled}
          className="bg-emerald-600 hover:bg-emerald-700"
        >
          <Play className="w-4 h-4 mr-2" />
          Start Simulation
        </Button>
      ) : (
        <Button
          data-testid="stop-simulation-button"
          onClick={onStopSimulation}
          className="bg-red-600 hover:bg-red-700"
        >
          <Square className="w-4 h-4 mr-2" />
          Stop Simulation
        </Button>
      )}

      <Button
        data-testid="export-button"
        onClick={onExport}
        variant="outline"
        disabled={disabled}
        className="border-slate-600 text-slate-200 hover:bg-slate-700"
      >
        <Download className="w-4 h-4 mr-2" />
        Export CSV
      </Button>
    </div>
  );
};
