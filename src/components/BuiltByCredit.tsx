interface BuiltByCreditProps {
  className?: string;
  /** Use when the credit sits on a light scrim while the page itself stays in dark mode. */
  onLight?: boolean;
}

/** Credit linking to Earnformation on X. Layout matches the previous plain paragraph. */
export function BuiltByCredit({ className = '', onLight = false }: BuiltByCreditProps) {
  return (
    <a
      href="https://x.com/EarnFormation"
      target="_blank"
      rel="noopener noreferrer"
      data-testid="built-by-credit"
      className={`block w-fit text-[11px] font-medium leading-snug transition-colors ${
        onLight
          ? 'text-slate-700 hover:text-slate-950'
          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100'
      } ${className}`}
    >
      Built by Earnformation
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
