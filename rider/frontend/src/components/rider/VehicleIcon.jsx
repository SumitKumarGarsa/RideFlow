import React from 'react';

const VEHICLE_ASSETS = {
  moto: '/images/vehicles/moto.png',
  motorcycle: '/images/vehicles/moto.png',
  auto: '/images/vehicles/auto.png',
  ev: '/images/vehicles/ev.png',
  go: '/images/vehicles/go.png',
  car: '/images/vehicles/go.png',
  premier: '/images/vehicles/premier.png',
  xl: '/images/vehicles/xl.png',
};

const VEHICLE_ALT = {
  moto: 'RideFlow Moto',
  motorcycle: 'RideFlow Moto',
  auto: 'RideFlow Auto',
  ev: 'RideFlow EV',
  go: 'RideFlow Go',
  car: 'RideFlow Go',
  premier: 'RideFlow Premier',
  xl: 'RideFlow XL',
};

/**
 * Premium 3D matte-clay isometric fleet renders (light & dark surface compatible).
 */
export default function VehicleIcon({ type = 'go', className = 'w-14 h-10', showBadge = false }) {
  const key = String(type || 'go').toLowerCase();
  const src = VEHICLE_ASSETS[key] || VEHICLE_ASSETS.go;
  const alt = VEHICLE_ALT[key] || 'RideFlow Vehicle';

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}>
      <img
        src={src}
        alt={alt}
        draggable={false}
        loading="eager"
        className="w-full h-full object-contain scale-[1.12] drop-shadow-[0_2px_5px_rgba(0,0,0,0.14)] dark:drop-shadow-[0_2px_6px_rgba(255,255,255,0.08)]"
      />
      {showBadge && key === 'ev' && (
        <span
          className="absolute -top-0.5 right-0 w-2.5 h-2.5 rounded-full bg-transit ring-2 ring-[var(--bg)]"
          title="Zero-emission EV"
        />
      )}
    </div>
  );
}
