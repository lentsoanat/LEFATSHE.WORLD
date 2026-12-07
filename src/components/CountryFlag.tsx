import { useEffect, useState } from 'react';

interface CountryFlagProps {
  svgUrl?: string;
  pngUrl?: string;
  alt: string;
  iso2?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'banner';
  waving?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CountryFlagProps['size']>, string> = {
  xs: 'w-5 h-3.5 text-[9px]',
  sm: 'w-7 h-5 text-[10px]',
  md: 'w-10 h-7 text-xs',
  lg: 'w-14 h-9 text-xs',
  banner: 'w-[104px] h-[68px] sm:w-[124px] sm:h-[80px] text-sm',
};

export function CountryFlag({
  svgUrl,
  pngUrl,
  alt,
  iso2,
  size = 'sm',
  waving = false,
  className = '',
}: CountryFlagProps) {
  const [failed, setFailed] = useState(false);
  const src = svgUrl || pngUrl;

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        aria-label={alt}
        className={`inline-flex items-center justify-center shrink-0 rounded-sm bg-slate-800 border border-white/15 font-mono font-semibold text-slate-300 select-none ${SIZE_CLASSES[size]} ${className}`}
      >
        {iso2 || '??'}
      </span>
    );
  }

  if (waving) {
    const isBanner = size === 'banner';
    return (
      <span
        data-waving-flag="true"
        className={`flag-wind-stage inline-block shrink-0 ${SIZE_CLASSES[size]} ${className}`}
      >
        <span
          className={`flag-wind-fabric relative block h-full w-full overflow-hidden ${
            isBanner
              ? 'rounded-lg border border-white/25 shadow-[0_12px_28px_-8px_rgba(2,6,23,0.75)]'
              : 'rounded-[5px] border border-white/20 shadow-[0_6px_16px_-6px_rgba(2,6,23,0.55)]'
          } bg-slate-900`}
        >
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
          <span aria-hidden="true" className="flag-wind-sheen" />
          <span aria-hidden="true" className="flag-wind-hoist" />
        </span>
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`inline-block shrink-0 rounded-sm object-cover border border-white/15 bg-slate-900 ${SIZE_CLASSES[size]} ${className}`}
    />
  );
}
