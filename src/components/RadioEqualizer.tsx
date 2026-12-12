interface RadioEqualizerProps {
  active: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

const BAR_HEIGHTS_IDLE = ['34%', '56%', '42%', '64%', '38%'];
const BAR_CONFIGS = [
  { duration: '0.68s', delay: '0s' },
  { duration: '0.54s', delay: '0.11s' },
  { duration: '0.76s', delay: '0.22s' },
  { duration: '0.6s', delay: '0.07s' },
  { duration: '0.72s', delay: '0.18s' },
];

/**
 * GPU-composited 5-bar live audio spectrum indicator (transform: scaleY only).
 * Animates only while radio audio is genuinely playing; rests cleanly when idle.
 */
export function RadioEqualizer({
  active,
  size = 'sm',
  className = '',
}: RadioEqualizerProps) {
  const containerClass = size === 'md' ? 'h-4 gap-[2.5px]' : 'h-3.5 gap-[2px]';
  const barWidth = size === 'md' ? 'w-[3px]' : 'w-[2.5px]';

  return (
    <span
      className={`inline-flex shrink-0 items-end ${containerClass} ${className}`}
      aria-hidden="true"
    >
      {BAR_CONFIGS.map((bar, idx) => (
        <span
          key={idx}
          className={`${barWidth} h-full origin-bottom rounded-full transition-opacity duration-200 ${
            active
              ? 'radio-eq-bar bg-gradient-to-t from-cyan-600 via-cyan-400 to-teal-300 dark:from-cyan-500 dark:via-cyan-300 dark:to-emerald-300 opacity-100'
              : 'bg-slate-400/60 dark:bg-slate-500/60 opacity-70'
          }`}
          style={
            active
              ? {
                  animationDuration: bar.duration,
                  animationDelay: bar.delay,
                }
              : {
                  transform: `scaleY(${parseInt(BAR_HEIGHTS_IDLE[idx], 10) / 100})`,
                }
          }
        />
      ))}
    </span>
  );
}
