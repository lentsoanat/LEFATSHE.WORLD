interface BuiltByCreditProps {
  className?: string;
  /** Use when the credit sits on a light scrim while the page itself stays in dark mode. */
  onLight?: boolean;
}

/** Credit for Earnformation. The link opens his X account in a new tab. */
export function BuiltByCredit({ className = '', onLight = false }: BuiltByCreditProps) {
  return (
    <p className={`text-[11px] leading-snug ${onLight ? 'text-slate-600' : 'text-slate-500 dark:text-slate-400'} ${className}`}>
      <a
        href="https://x.com/EarnFormation"
        target="_blank"
        rel="noopener noreferrer"
        className={`rounded-sm font-medium underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
          onLight
            ? 'text-slate-900 hover:text-cyan-800'
            : 'text-slate-700 hover:text-cyan-800 dark:text-slate-200 dark:hover:text-cyan-200'
        }`}
      >
        Built by Earnformation
      </a>
    </p>
  );
}
