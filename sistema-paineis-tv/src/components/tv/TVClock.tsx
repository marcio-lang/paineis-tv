import React, { memo, useEffect, useState } from 'react';

interface TVClockProps {
  timeClassName?: string;
  dateClassName?: string;
  timeStyle?: React.CSSProperties;
  dateStyle?: React.CSSProperties;
  containerClassName?: string;
  refreshIntervalMs?: number;
}

export const TVClock: React.FC<TVClockProps> = memo(({
  timeClassName = 'text-3xl font-bold mb-1 tabular-nums text-white drop-shadow',
  dateClassName = 'text-lg text-white/90 drop-shadow',
  timeStyle,
  dateStyle,
  containerClassName = 'text-right',
  refreshIntervalMs = 15000,
}) => {
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => {
      setCurrentTime(new Date());
    }, Math.max(1000, refreshIntervalMs));

    return () => window.clearInterval(interval);
  }, [refreshIntervalMs]);

  return (
    <div className={containerClassName}>
      <div className={timeClassName} style={timeStyle}>
        {currentTime.toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        })}
      </div>
      <div className={dateClassName} style={dateStyle}>
        {currentTime.toLocaleDateString('pt-BR', {
          weekday: 'long',
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })}
      </div>
    </div>
  );
});

TVClock.displayName = 'TVClock';
