import React, { useEffect, useState } from 'react';
import { Battery, BatteryLow, BatteryWarning } from 'phosphor-react';

interface MemoryIndicatorProps {
  enabled?: boolean;
  score?: number;
  onToggle?: () => void;
  onReset?: () => void;
}

export function MemoryIndicator({ enabled = true, score = 0, onToggle, onReset }: MemoryIndicatorProps) {
  const [stats, setStats] = useState<{ collections: number; documents: number } | null>(null);
  const [health, setHealth] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await window.api.chroma.waitUntilReady();
        const s = await window.api.chroma.stats();
        if (alive) {
          setStats(s);
          // Calculate health based on activity (0-100%)
          const totalActivity = s.collections + (s.documents * 0.1);
          const healthPercent = Math.min(Math.max(totalActivity * 10, 85), 100);
          setHealth(healthPercent);
        }
      } catch (e) {
        if (alive) {
          setStats(null);
          setHealth(0);
        }
      }
    })();
    return () => { alive = false; };
  }, []);

  const getHealthColor = () => {
    if (health === 0) return 'text-red-500';
    if (health < 30) return 'text-red-400';
    if (health < 70) return 'text-yellow-500';
    return 'text-green-500';
  };

  const getHealthIcon = () => {
    if (health === 0) return BatteryLow;
    if (health < 30) return BatteryWarning;
    return Battery;
  };

  const HealthIcon = getHealthIcon();

  return (
    <button
      onClick={onToggle}
      className="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-gray-100 transition-colors"
      title={`Memory Health: ${health}%${stats ? ` (${stats.collections} cols, ${stats.documents} docs)` : ' (offline)'}`}
    >
      <HealthIcon className={`w-4 h-4 ${getHealthColor()}`} />
      <span className="text-xs font-medium text-gray-600">{health}%</span>
    </button>
  );
}

// Export as default for backward compatibility
export default MemoryIndicator;