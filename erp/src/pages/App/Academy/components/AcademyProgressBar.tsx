import React from 'react';

interface AcademyProgressBarProps {
  value: number;
  max?: number;
  label: string;
  heightClass?: string;
  complete?: boolean;
  className?: string;
}

export const AcademyProgressBar: React.FC<AcademyProgressBarProps> = ({
  value,
  max = 100,
  label,
  heightClass = 'h-2',
  complete = false,
  className = '',
}) => {
  const safeMax = max > 0 ? max : 100;
  const clampedValue = Math.max(0, Math.min(value, safeMax));

  return (
    <progress
      value={clampedValue}
      max={safeMax}
      aria-label={label}
      className={`academy-progress ${heightClass} ${complete ? 'academy-progress--complete' : ''} ${className}`}
    />
  );
};

export default AcademyProgressBar;
