import React, { useEffect, useState } from 'react';
import type { FilterMode } from '../engine/CanvasCompositor';
import './FilterLabel.css';

interface FilterLabelProps {
  filterMode: FilterMode;
}

export const FilterLabel: React.FC<FilterLabelProps> = ({ filterMode }) => {
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    setPulse(true);
    const timer = setTimeout(() => setPulse(false), 300);
    return () => clearTimeout(timer);
  }, [filterMode]);

  const getLabel = (mode: FilterMode) => {
    switch (mode) {
      case 'neon-wireframe-face': return 'Neon Face Scan';
      case 'charcoal-sketch': return 'Charcoal Sketch';
      case 'thermal-vision': return 'Thermal Vision';
      case 'permanent-glitchcore-grid': return '⚡ Glitch Grid (Permanent)';
      case 'neon-hazard-grid': return '☢️ Neon Hazard';
      case 'cyber-blood-grid': return '🩸 Cyber Blood';
      case 'toxic-sludge-grid': return '🧪 Toxic Sludge';
      case 'ghost-static-grid': return '👻 Ghost Static';
      case 'infrared-film': return 'Infrared Film';
      case 'diagonal-rainbow-distortion': return 'Rainbow Distortion';
      case 'clean': return 'Clean (Off)';
      default: return mode;
    }
  };

  return (
    <div className={`filter-label-container ${pulse ? 'pulse' : ''}`}>
      <span className="filter-label-text">{getLabel(filterMode)}</span>
    </div>
  );
};
