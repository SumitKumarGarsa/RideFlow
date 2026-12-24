import React from 'react';

export default function BrandMark({ size = 'md', showWordmark = true, className = '' }) {
  const iconSizes = {
    sm: 'w-7 h-7 rounded-lg',
    md: 'w-8 h-8 rounded-[10px]',
    lg: 'w-10 h-10 rounded-xl',
  };

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div
        className={`${iconSizes[size]} bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center shrink-0 transition-colors`}
      >
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 17h4.5a3.5 3.5 0 0 0 0-7H7a3 3 0 0 1 0-6h11" />
          <path d="M15 1l3.5 3L15 7" />
          <circle cx="19" cy="17" r="2.2" fill="currentColor" stroke="none" />
        </svg>
      </div>
      {showWordmark && (
        <span className="font-extrabold tracking-[-0.03em] text-[var(--ink)] text-[17px] leading-none">
          RideFlow
        </span>
      )}
    </div>
  );
}
