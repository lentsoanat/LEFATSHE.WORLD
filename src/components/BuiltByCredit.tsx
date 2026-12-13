interface BuiltByCreditProps {
  className?: string;
  /** Use when the credit sits on a light scrim while the page itself stays in dark mode. */
  onLight?: boolean;
}

/** Plain-text credit for Earnformation. */
export function BuiltByCredit({ className = '', onLight = false }: BuiltByCreditProps) {
  return (
    <p
      className={`text-[11px] font-medium leading-snug ${
        onLight ? 'text-slate-700' : 'text-slate-500 dark:text-slate-400'
      } ${className}`}
    >
      Built by Earnformation
    </p>
  );
}
