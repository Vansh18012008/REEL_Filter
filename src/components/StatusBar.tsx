import React from 'react';
import { Video, Loader2 } from 'lucide-react';
import './StatusBar.css';

interface StatusBarProps {
  handCount: number;
  isRecording: boolean;
  onToggleRecord: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({ handCount, isRecording, onToggleRecord }) => {
  const getStatusText = () => {
    if (handCount === 2) return 'Mask Active';
    if (handCount === 1) return 'Need 2 hands';
    return 'Waiting for hands...';
  };

  return (
    <div className="status-bar">
      <div className="tracking-status">
        <div className={`status-dot ${handCount === 2 ? 'active' : handCount === 1 ? 'partial' : ''}`} />
        <span className="status-text">{getStatusText()}</span>
      </div>

      <button 
        className={`record-btn ${isRecording ? 'recording' : ''}`}
        onClick={onToggleRecord}
      >
        {isRecording ? (
          <>
            <Loader2 className="spinner" size={18} />
            Stop & Save
          </>
        ) : (
          <>
            <Video size={18} />
            Record
          </>
        )}
      </button>
    </div>
  );
};
