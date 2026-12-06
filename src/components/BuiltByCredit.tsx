interface BuiltByCreditProps {
  className?: string;
}

/** Credit for Earnformation. The link opens his X account in a new tab. */
export function BuiltByCredit({ className = '' }: BuiltByCreditProps) {
  return (
    <p className={`text-[11px] leading-snug text-slate-500 dark:text-slate-400 ${className}`}>
      <a
        href="https://x.com/EarnFormation"
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-sm font-medium text-slate-700 underline-offset-2 hover:text-cyan-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 dark:text-slate-200 dark:hover:text-cyan-200"
      >
        Built by Earnformation
      </a>
    </p>
  );
}
