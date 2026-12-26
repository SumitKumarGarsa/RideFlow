// Top-down architectural SVG vehicle silhouettes pointing North (0 deg)

export function shortestAngle(fromDeg, toDeg) {
  const from = Number.isFinite(fromDeg) ? fromDeg : 0;
  const to = Number.isFinite(toDeg) ? toDeg : 0;
  const delta = ((to - from + 540) % 360) - 180;
  return from + delta;
}

export function haversineMeters(from, to) {
  if (!from || !to) return 0;
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(to[0] - from[0]);
  const dLng = toRad(to[1] - from[1]);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from[0])) * Math.cos(toRad(to[0])) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function computeBearing(from, to) {
  if (!from || !to) return 0;
  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;
  const lat1 = toRad(from[0]);
  const lat2 = toRad(to[0]);
  const dLng = toRad(to[1] - from[1]);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function vehicleSvgTopDown(type, isDark) {
  const body = isDark ? '#F3F3EE' : '#181816';
  const bodySoft = isDark ? '#2B2B27' : '#FFFFFF';
  const stroke = isDark ? '#0F0F0E' : '#181816';
  const glass = isDark ? '#3F3F3A' : '#2C2C28';

  if (type === 'moto' || type === 'motorcycle') {
    return `<svg viewBox="0 0 40 40" width="36" height="36" style="filter:drop-shadow(0 3px 6px rgba(0,0,0,0.34));">
      <rect x="17" y="4" width="6" height="32" rx="3" fill="${body}" stroke="${stroke}" stroke-width="0.9"/>
      <path d="M10 13.5h20" stroke="${body}" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="20" cy="20" r="5.6" fill="#D97706" stroke="#FFFFFF" stroke-width="1.5"/>
      <path d="M16.5 18.2c1.8-1.4 5.2-1.4 7 0" stroke="#181816" stroke-width="1.3" stroke-linecap="round" fill="none"/>
      <rect x="18" y="3" width="4" height="2" rx="1" fill="#FEF3C7"/>
    </svg>`;
  }

  if (type === 'auto') {
    return `<svg viewBox="0 0 40 40" width="36" height="36" style="filter:drop-shadow(0 3px 6px rgba(0,0,0,0.34));">
      <path d="M13 10c0-3.2 3.1-5.5 7-5.5s7 2.3 7 5.5v20.5c0 2.5-2.1 4.5-4.8 4.5h-4.4C15.1 35 13 33 13 30.5V10Z" fill="#15803D" stroke="#FFFFFF" stroke-width="1.4"/>
      <path d="M13 15.5h14v15.2c0 2-1.6 3.5-3.6 3.5h-6.8c-2 0-3.6-1.5-3.6-3.5V15.5Z" fill="#D97706"/>
      <path d="M15 9.2c1.6-2 8.4-2 10 0l.8 4.2H14.2L15 9.2Z" fill="${glass}"/>
      <circle cx="20" cy="6.2" r="1.4" fill="#FEF3C7"/>
    </svg>`;
  }

  const isEv = type === 'ev';
  const isXl = type === 'xl';
  const isPremier = type === 'premier';
  const shellFill = isPremier ? '#111111' : bodySoft;
  const shellStroke = isPremier ? '#FFFFFF' : isEv ? '#15803D' : stroke;
  const w = isXl ? 20 : 18;
  const x = (40 - w) / 2;
  const h = isXl ? 33 : 30;
  const y = (40 - h) / 2;

  return `<svg viewBox="0 0 40 40" width="${isXl ? 40 : 38}" height="${isXl ? 40 : 38}" style="filter:drop-shadow(0 4px 8px rgba(0,0,0,0.36));">
    <rect x="${x - 1.3}" y="${y + 4.5}" width="2.2" height="5.5" rx="1" fill="#111111"/>
    <rect x="${x + w - 0.9}" y="${y + 4.5}" width="2.2" height="5.5" rx="1" fill="#111111"/>
    <rect x="${x - 1.3}" y="${y + h - 10}" width="2.2" height="5.5" rx="1" fill="#111111"/>
    <rect x="${x + w - 0.9}" y="${y + h - 10}" width="2.2" height="5.5" rx="1" fill="#111111"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${isXl ? 5 : 6.2}" fill="${shellFill}" stroke="${shellStroke}" stroke-width="1.6"/>
    <path d="M${x + 2.4} ${y + 9.2} Q20 ${y + 5.8} ${x + w - 2.4} ${y + 9.2} L${x + w - 3.2} ${y + 13} L${x + 3.2} ${y + 13} Z" fill="${glass}"/>
    <rect x="${x + 3.2}" y="${y + 13.6}" width="${w - 6.4}" height="${h - 21.5}" rx="2.6" fill="${isEv ? '#ECFDF3' : isPremier ? '#2A2A27' : '#F4F4F0'}" stroke="${isEv ? '#15803D' : isPremier ? '#444440' : '#D4D4CE'}" stroke-width="0.8"/>
    ${isEv ? `<path d="M20.6 15.8l-2 3.4h2.2l-1.1 3.1 2.4-3.7h-2.1l.6-2.8Z" fill="#15803D"/>` : ''}
    <path d="M${x + 3.3} ${y + h - 7.1} L${x + w - 3.3} ${y + h - 7.1} L${x + w - 2.6} ${y + h - 3.8} Q20 ${y + h - 2.2} ${x + 2.6} ${y + h - 3.8} Z" fill="${glass}"/>
    <rect x="${x + 2.2}" y="${y + 0.6}" width="3.8" height="1.6" rx="0.8" fill="#FEF3C7"/>
    <rect x="${x + w - 6}" y="${y + 0.6}" width="3.8" height="1.6" rx="0.8" fill="#FEF3C7"/>
  </svg>`;
}

export function buildVehicleDivIcon({
  type = 'go',
  heading = 0,
  isDark = false,
} = {}) {
  const html = `<div style="position:relative;width:48px;height:48px;display:flex;align-items:center;justify-content:center;">
    <div style="position:absolute;top:50%;left:50%;width:44px;height:44px;transform:translate(-50%,-50%);border-radius:999px;background:rgba(21,128,61,0.16);border:1.5px solid rgba(21,128,61,0.45);pointer-events:none;"></div>
    <div class="rf-vehicle-rot" style="transform:rotate(${heading}deg);transform-origin:50% 50%;will-change:transform;display:flex;align-items:center;justify-content:center;">
      ${vehicleSvgTopDown(type, isDark)}
    </div>
  </div>`;

  return {
    className: '',
    html,
    iconSize: [48, 48],
    iconAnchor: [24, 24],
  };
}
