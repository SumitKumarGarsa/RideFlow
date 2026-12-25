import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Plus, Minus } from 'lucide-react';
import { useCaptainStore } from '../context/CaptainStoreContext';
import { buildSmoothRoute, captainApi } from '../services/api';

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function pinHtml(kind, label) {
  const color = kind === 'pickup' ? '#15803D' : '#111111';
  const radius = kind === 'pickup' ? '999px' : '3px';
  return `<div style="position:relative;width:16px;height:16px;display:flex;align-items:center;justify-content:center;">
    ${
      label
        ? `<div style="position:absolute;bottom:22px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#111111;color:#fff;font-size:11px;font-weight:700;padding:3px 8px;border-radius:7px;box-shadow:0 6px 18px rgba(0,0,0,0.25);">${label}</div>`
        : ''
    }
    <div style="width:14px;height:14px;border-radius:${radius};background:${color};border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.3);"></div>
  </div>`;
}

export default function CaptainMap() {
  const { theme, livePos, activeRide } = useCaptainStore();
  const isDark = theme === 'dark';
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const routeLayerRef = useRef(null);
  const captainMarkerRef = useRef(null);
  const fittedRideKeyRef = useRef('');
  const [liveRoute, setLiveRoute] = useState({ rideId: null, path: null });

  const center = livePos || { ltd: 28.6315, lng: 77.2167 };

  useEffect(() => {
    if (!activeRide || activeRide.category === 'rental') return undefined;
    const pCoords =
      activeRide.pickupPlace?.coords?.length === 2
        ? activeRide.pickupPlace.coords
        : [28.6315, 77.2167];
    const dCoords =
      activeRide.destinationPlace?.coords?.length === 2
        ? activeRide.destinationPlace.coords
        : [28.6129, 77.2295];
    let cancelled = false;
    captainApi
      .getRoute(pCoords, dCoords)
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.path) && res.data.path.length >= 2) {
          setLiveRoute({ rideId: activeRide._id, path: res.data.path });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeRide]);

  useEffect(() => {
    if (!elRef.current || mapRef.current) return;
    const map = L.map(elRef.current, {
      center: [center.ltd, center.lng],
      zoom: 14,
      zoomControl: false,
      attributionControl: true,
    });
    L.tileLayer(OSM_TILES, {
      maxZoom: 19,
      className: 'rf-map-tiles',
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const resizeTimer = setTimeout(() => {
      if (mapRef.current === map) map.invalidateSize();
    }, 200);
    return () => {
      clearTimeout(resizeTimer);
      captainMarkerRef.current = null;
      map.stop();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    if (activeRide) {
      const pCoords =
        activeRide.pickupPlace?.coords?.length === 2
          ? activeRide.pickupPlace.coords
          : [28.6315, 77.2167];
      const dCoords =
        activeRide.destinationPlace?.coords?.length === 2
          ? activeRide.destinationPlace.coords
          : [28.6129, 77.2295];

      L.marker(pCoords, {
        icon: L.divIcon({
          className: '',
          html: pinHtml('pickup', activeRide.pickupPlace?.name || activeRide.pickup),
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
      }).addTo(layer);

      if (activeRide.category !== 'rental') {
        L.marker(dCoords, {
          icon: L.divIcon({
            className: '',
            html: pinHtml('destination', activeRide.destinationPlace?.name || activeRide.destination),
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          }),
        }).addTo(layer);

        const tripLine =
          liveRoute.rideId === activeRide._id && liveRoute.path?.length >= 2
            ? liveRoute.path
            : buildSmoothRoute(pCoords, dCoords);
        L.polyline(tripLine, {
          color: isDark ? '#F5F5F2' : '#111111',
          weight: 4,
          opacity: 0.9,
        }).addTo(layer);
      }

      if (activeRide.status === 'accepted' && livePos) {
        const approach = buildSmoothRoute([livePos.ltd, livePos.lng], pCoords);
        L.polyline(approach, {
          color: '#15803D',
          weight: 3.5,
          dashArray: '7, 8',
          className: 'rf-route-dash',
        }).addTo(layer);
      }

      // Frame pickup/drop cleanly once per ride stage above the minimized mobile bar
      const fitKey = `${activeRide._id}:${activeRide.status}`;
      if (fittedRideKeyRef.current !== fitKey) {
        fittedRideKeyRef.current = fitKey;
        const isDesktop = window.innerWidth >= 1024;
        const pts = [pCoords];
        if (activeRide.category !== 'rental') pts.push(dCoords);
        if (activeRide.status === 'accepted' && livePos) pts.push([livePos.ltd, livePos.lng]);
        if (pts.length >= 2) {
          map.fitBounds(L.latLngBounds(pts), {
            paddingTopLeft: isDesktop ? [450, 90] : [44, 84],
            paddingBottomRight: isDesktop ? [60, 70] : [44, 210],
            maxZoom: 15,
            animate: true,
            duration: 0.45,
          });
        }
      }
    } else {
      fittedRideKeyRef.current = '';
    }

    if (!livePos) return;

    const icon = L.divIcon({
      className: '',
      html: `<div style="width:36px;height:36px;border-radius:999px;background:#15803D;color:#fff;border:3px solid #fff;box-shadow:0 8px 20px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/></svg>
      </div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    if (!captainMarkerRef.current) {
      captainMarkerRef.current = L.marker([livePos.ltd, livePos.lng], { icon, zIndexOffset: 900 }).addTo(map);
    } else {
      captainMarkerRef.current.setLatLng([livePos.ltd, livePos.lng]);
      captainMarkerRef.current.setIcon(icon);
    }
  }, [livePos?.ltd, livePos?.lng, activeRide, liveRoute, isDark]);

  return (
    <div className="relative w-full h-full">
      <div ref={elRef} className="w-full h-full" />
      <div className="absolute right-4 bottom-8 z-[450] flex flex-col gap-2">
        <div className="flex flex-col rounded-xl rf-panel shadow-card overflow-hidden">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Zoom in"
            className="w-9 h-9 flex items-center justify-center hover:bg-[var(--bg-stone)] border-b rf-divider"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Zoom out"
            className="w-9 h-9 flex items-center justify-center hover:bg-[var(--bg-stone)]"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => livePos && mapRef.current?.flyTo([livePos.ltd, livePos.lng], 14, { duration: 0.4 })}
          aria-label="Center on my location"
          className="w-9 h-9 rounded-xl rf-panel shadow-card flex items-center justify-center hover:bg-[var(--bg-stone)]"
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
