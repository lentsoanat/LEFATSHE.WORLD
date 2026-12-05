import { useState } from 'react';

interface CountryFlagProps {
  svgUrl?: string;
  pngUrl?: string;
  alt: string;
  iso2?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<CountryFlagProps['size']>, string> = {
  xs: 'w-5 h-3.5 text-[9px]',
  sm: 'w-7 h-5 text-[10px]',
  md: 'w-10 h-7 text-xs',
  lg: 'w-14 h-9 text-xs',
};

export function CountryFlag({
  svgUrl,
  pngUrl,
  alt,
  iso2,
  size = 'sm',
}: CountryFlagProps) {
  const [failed, setFailed] = useState(false);
  const src = svgUrl || pngUrl;

  if (!src || failed) {
    return (
      <span
        aria-label={alt}
        className={`inline-flex items-center justify-center shrink-0 rounded-sm bg-slate-800 border border-white/15 font-mono font-semibold text-slate-300 select-none ${SIZE_CLASSES[size]}`}
      >
        {iso2 || '??'}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`inline-block shrink-0 rounded-sm object-cover border border-white/15 bg-slate-900 ${SIZE_CLASSES[size]}`}
    />
  );
}
