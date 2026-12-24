import React from 'react';

/**
 * Crisp, detailed architectural vector silhouettes for RideFlow's fleet.
 * Strictly neutral obsidian/charcoal with restrained transit green & signal amber accents.
 */
export default function VehicleIcon({ type = 'go', className = 'w-12 h-8', showBadge = false }) {
  const props = {
    viewBox: '0 0 80 44',
    fill: 'none',
    className,
    xmlns: 'http://www.w3.org/2000/svg',
    'aria-hidden': true,
  };

  let graphic = null;

  if (type === 'moto') {
    graphic = (
      <svg {...props}>
        {/* Ground shadow */}
        <ellipse cx="40" cy="39" rx="28" ry="2.2" fill="currentColor" fillOpacity="0.1" />
        {/* Wheels */}
        <circle cx="19" cy="31" r="8.2" fill="var(--bg)" stroke="currentColor" strokeWidth="3.2" />
        <circle cx="19" cy="31" r="3.4" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="61" cy="31" r="8.2" fill="var(--bg)" stroke="currentColor" strokeWidth="3.2" />
        <circle cx="61" cy="31" r="3.4" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.6" />
        {/* Rear fender & exhaust */}
        <path d="M12 25c2-4 7-6 12-5l9 9h14" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M15 32h13" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        {/* Fuel tank & sculpted body */}
        <path d="M24 20h15l7 10H31l-7-10Z" fill="currentColor" />
        <path d="M35 20l6-5c3-2 7-2 10 1l3 4-4 5H39l-4-5Z" fill="#D97706" />
        {/* Seat */}
        <path d="M18 19.5h17c1.5 0 2.5-1 2-2.2H20c-1.8 0-2.6 1-2 2.2Z" fill="currentColor" fillOpacity="0.72" />
        {/* Front fork & handlebar */}
        <path d="M51 12l10 19" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <path d="M47 10h8l2 2.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        {/* Headlight */}
        <path d="M54 17l5.5 1.5-2 3.5-4.5-1.5" fill="currentColor" />
      </svg>
    );
  } else if (type === 'auto') {
    graphic = (
      <svg {...props}>
        <ellipse cx="40" cy="39" rx="27" ry="2.2" fill="currentColor" fillOpacity="0.1" />
        {/* Canopy roof */}
        <path d="M16 14c0-3.5 3-6 6.8-6h26c4.5 0 8.5 3 10.2 7.5L62 24v7.5H16V14Z" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
        {/* Iconic green lower body */}
        <path d="M16 23h46v8.5H16V23Z" fill="#15803D" />
        {/* Amber roof stripe */}
        <path d="M17.5 12h39.5" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
        {/* Side window divider & windshield */}
        <path d="M33 9v14M49 9l3.5 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M51 12h5.2l3.3 9.5H51V12Z" fill="currentColor" fillOpacity="0.22" />
        {/* Headlight */}
        <rect x="60.5" y="25" width="3.5" height="3.2" rx="1" fill="#FDE68A" stroke="currentColor" strokeWidth="1" />
        {/* Wheels */}
        <circle cx="25" cy="32.5" r="5.8" fill="var(--bg)" stroke="currentColor" strokeWidth="2.8" />
        <circle cx="25" cy="32.5" r="2" fill="currentColor" />
        <circle cx="55" cy="32.5" r="5.8" fill="var(--bg)" stroke="currentColor" strokeWidth="2.8" />
        <circle cx="55" cy="32.5" r="2" fill="currentColor" />
      </svg>
    );
  } else if (type === 'ev') {
    graphic = (
      <svg {...props}>
        <ellipse cx="40" cy="39" rx="31" ry="2.2" fill="currentColor" fillOpacity="0.1" />
        {/* Sleek aero body */}
        <path d="M9 28.5l2.5-6.5c1-2.5 3-4.2 5.6-4.8l4.4-5.2C23.5 9.6 26.8 8.5 30.5 8.5h15.5c4.2 0 7.8 2 10.2 5.2l4 5.3 6.5 1.8c2.2.6 3.8 2.5 3.8 4.8v4.9H9v-2Z" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
        {/* Glasshouse */}
        <path d="M23 18.5l3.5-5.8h18.2l5 5.8H23Z" fill="currentColor" fillOpacity="0.22" />
        <path d="M36 12.7v5.8" stroke="var(--bg)" strokeWidth="2" />
        {/* Green EV accent sill & lightning bolt */}
        <path d="M16 29h48" stroke="#15803D" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M39.5 19.5l-3.5 5h3l-1.5 4.2 4.5-5.4h-3l1.5-3.8h-1Z" fill="#15803D" />
        {/* Wheels */}
        <circle cx="23" cy="31.5" r="6.3" fill="var(--bg)" stroke="currentColor" strokeWidth="2.8" />
        <circle cx="23" cy="31.5" r="2.2" fill="currentColor" />
        <circle cx="57" cy="31.5" r="6.3" fill="var(--bg)" stroke="currentColor" strokeWidth="2.8" />
        <circle cx="57" cy="31.5" r="2.2" fill="currentColor" />
      </svg>
    );
  } else if (type === 'premier') {
    graphic = (
      <svg {...props}>
        <ellipse cx="40" cy="39" rx="33" ry="2.2" fill="currentColor" fillOpacity="0.12" />
        {/* Sedan elongated profile */}
        <path d="M6 27.5l3.2-5.2c1.2-1.8 3.2-2.8 5.5-2.8h4.8l5-6.2C26.8 10.6 29.8 9.2 33.2 9.2h15c3.8 0 7.2 1.8 9.6 4.8l5 5.5 7.2 1.8c2.4.6 4 2.5 4 4.8v3.4H6v-2Z" fill="currentColor" fillOpacity="0.88" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        {/* Crisp cabin windows */}
        <path d="M24 19.5l4.2-6h18.8l5.2 6H24Z" fill="var(--bg)" fillOpacity="0.92" />
        <path d="M38 13.5v6" stroke="currentColor" strokeWidth="2" />
        {/* Headlight & taillight */}
        <rect x="69" y="22.8" width="4.5" height="2.4" rx="1" fill="#FEF3C7" />
        <rect x="7" y="22.5" width="3.5" height="2.4" rx="1" fill="#FCA5A5" />
        {/* Alloy wheels */}
        <circle cx="21" cy="31" r="6.5" fill="var(--bg)" stroke="currentColor" strokeWidth="2.9" />
        <circle cx="21" cy="31" r="2.6" fill="currentColor" />
        <circle cx="59" cy="31" r="6.5" fill="var(--bg)" stroke="currentColor" strokeWidth="2.9" />
        <circle cx="59" cy="31" r="2.6" fill="currentColor" />
      </svg>
    );
  } else if (type === 'xl') {
    graphic = (
      <svg {...props}>
        <ellipse cx="40" cy="39" rx="33" ry="2.2" fill="currentColor" fillOpacity="0.12" />
        {/* Tall boxy SUV silhouette */}
        <path d="M8 29.5V15c0-3.3 2.7-6 6-6h32.5c4.2 0 7.8 2.2 9.8 5.8l3.7 6 8.5 2c2.1.5 3.5 2.4 3.5 4.5v2.2H8Z" fill="currentColor" fillOpacity="0.88" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        {/* Three-row glasshouse */}
        <rect x="13" y="13" width="12" height="6.2" rx="1.2" fill="var(--bg)" fillOpacity="0.92" />
        <rect x="27.5" y="13" width="13.5" height="6.2" rx="1.2" fill="var(--bg)" fillOpacity="0.92" />
        <path d="M43.5 13h7.2l4.2 6.2H43.5V13Z" fill="var(--bg)" fillOpacity="0.92" />
        {/* Roof rail */}
        <path d="M15 7.5h29" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        {/* Wheels */}
        <circle cx="22.5" cy="31.5" r="6.8" fill="var(--bg)" stroke="currentColor" strokeWidth="3" />
        <circle cx="22.5" cy="31.5" r="2.6" fill="currentColor" />
        <circle cx="57.5" cy="31.5" r="6.8" fill="var(--bg)" stroke="currentColor" strokeWidth="3" />
        <circle cx="57.5" cy="31.5" r="2.6" fill="currentColor" />
      </svg>
    );
  } else {
    // 'go' compact hatchback
    graphic = (
      <svg {...props}>
        <ellipse cx="40" cy="39" rx="30" ry="2.2" fill="currentColor" fillOpacity="0.1" />
        <path d="M10 28.5l2.8-8.5c1.1-3.2 3.5-5.8 6.8-7.2 2.4-1 5.2-1.8 8.4-1.8h15.5c4.3 0 8 2 10.4 5.5l3.6 4.8 7 1.8c2.1.5 3.5 2.4 3.5 4.5v2.4H10v-1.5Z" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
        <path d="M21 19l3.6-5.2h18l4.4 5.2H21Z" fill="currentColor" fillOpacity="0.24" />
        <path d="M34 13.8V19" stroke="var(--bg)" strokeWidth="2" />
        <rect x="64" y="23.5" width="3.5" height="2.4" rx="1" fill="#D97706" />
        <circle cx="22.5" cy="31.5" r="6.3" fill="var(--bg)" stroke="currentColor" strokeWidth="2.8" />
        <circle cx="22.5" cy="31.5" r="2.2" fill="currentColor" />
        <circle cx="56.5" cy="31.5" r="6.3" fill="var(--bg)" stroke="currentColor" strokeWidth="2.8" />
        <circle cx="56.5" cy="31.5" r="2.2" fill="currentColor" />
      </svg>
    );
  }

  return (
    <div className="relative inline-flex items-center justify-center shrink-0 text-[var(--ink)]">
      {graphic}
      {showBadge && type === 'ev' && (
        <span
          className="absolute -top-0.5 right-0 w-2.5 h-2.5 rounded-full bg-transit ring-2 ring-[var(--bg)]"
          title="Zero-emission EV"
        />
      )}
    </div>
  );
}
