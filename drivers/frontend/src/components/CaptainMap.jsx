import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Plus, Minus, Navigation } from 'lucide-react';
import { useCaptainStore } from '../context/CaptainStoreContext';
import { buildSmoothRoute, captainApi } from '../services/api';
import {
  buildVehicleDivIcon,
  computeBearing,
  haversineMeters,
  shortestAngle,
} from '../utils/mapVehicleIcons';

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function smartMaxZoom(bounds) {
  if (!bounds?.isValid?.()) return 15;
  const distM = haversineMeters(
    [bounds.getSouthWest().lat, bounds.getSouthWest().lng],
    [bounds.getNorthEast().lat, bounds.getNorthEast().lng]
  );
  if (distM < 450) return 18;
  if (distM < 1500) return 17;
  return 15;
}

function panToVisibleCaptain(map, target) {
  if (!map || !target) return;
  const z = map.getZoom();
  const pt = map.project(target, z);
  const isDesktop = window.innerWidth >= 1024;
  const shifted = map.unproject(pt.add([isDesktop ? -210 : 0, isDesktop ? 0 : 120]), z);
  map.panTo(shifted, { animate: true, duration: 0.6 });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pinHtml(kind, label) {
  const safeLabel = escapeHtml(label);
  const color = kind === 'pickup' ? '#15803D' : '#111111';
  const radius = kind === 'pickup' ? '999px' : '3px';
  return `<div style="position:relative;width:16px;height:16px;display:flex;align-items:center;justify-content:center;">
    ${
      safeLabel
        ? `<div style="position:absolute;bottom:22px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#111111;color:#fff;font-size:11px;font-weight:700;padding:3px 8px;border-radius:7px;box-shadow:0 6px 18px rgba(0,0,0,0.25);">${safeLabel}</div>`
        : ''
    }
    <div style="width:14px;height:14px;border-radius:${radius};background:${color};border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.3);"></div>
  </div>`;
}

export default function CaptainMap() {
  const { captain, theme, livePos, activeRide } = useCaptainStore();
  const isDark = theme === 'dark';
  const vehicleType = captain?.vehicle?.vehicleType || 'go';

  const elRef = useRef(null);
  const mapRef = useRef(null);
  const routeLayerRef = useRef(null);
  const approachLayerRef = useRef(null);
  const trailLayerRef = useRef(null);
  const trailCoordsRef = useRef([]);
  const trailStageRef = useRef('');
  const captainMarkerRef = useRef(null);
  const animRef = useRef({ raf: null, pos: null, heading: 0, isDark: false, vehicleType: '' });
  const fittedRideKeyRef = useRef('');
  const approachCacheRef = useRef({ key: '', lastPos: null, lastAt: 0, path: null });
  const initialCenterRef = useRef(livePos || { ltd: 28.6315, lng: 77.2167 });

  const [liveRoute, setLiveRoute] = useState({ rideId: null, path: null });
  const [followMe, setFollowMe] = useState(true);

  const activeRideId = activeRide?._id || null;
  const activeRideCategory = activeRide?.category || null;
  const activeRideStatus = activeRide?.status || null;
  const activeRidePickupCoords = activeRide?.pickupPlace?.coords || null;
  const activeRideDestCoords = activeRide?.destinationPlace?.coords || null;
  const activeRideStatusRef = useRef(null);
  const livePosRef = useRef(null);
  const livePosLat = livePos?.ltd ?? null;
  const livePosLng = livePos?.lng ?? null;
  const livePosHeading = livePos?.heading ?? null;

  useEffect(() => {
    livePosRef.current = livePos;
  }, [livePos]);

  useEffect(() => {
    activeRideStatusRef.current = activeRideStatus;
  }, [activeRideStatus]);

  useEffect(() => {
    if (!activeRideId || activeRideCategory === 'rental') return undefined;
    const pCoords = activeRidePickupCoords?.length === 2 ? activeRidePickupCoords : [28.6315, 77.2167];
    const dCoords = activeRideDestCoords?.length === 2 ? activeRideDestCoords : [28.6129, 77.2295];
    let cancelled = false;
    captainApi
      .getRoute(pCoords, dCoords)
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.path) && res.data.path.length >= 2) {
          setLiveRoute({ rideId: activeRideId, path: res.data.path });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeRideId, activeRideCategory, activeRidePickupCoords, activeRideDestCoords]);

  useEffect(() => {
    if (!elRef.current || mapRef.current) return;
    const animState = animRef.current;
    const map = L.map(elRef.current, {
      center: [initialCenterRef.current.ltd, initialCenterRef.current.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
    });
    L.tileLayer(OSM_TILES, {
      maxZoom: 19,
      className: 'rf-map-tiles',
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    approachLayerRef.current = L.layerGroup().addTo(map);
    trailLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const handleDragStart = () => setFollowMe(false);
    map.on('dragstart', handleDragStart);

    const resizeTimer = setTimeout(() => {
      if (mapRef.current === map) map.invalidateSize();
    }, 200);
    return () => {
      clearTimeout(resizeTimer);
      map.off('dragstart', handleDragStart);
      if (animState.raf) cancelAnimationFrame(animState.raf);
      captainMarkerRef.current = null;
      map.stop();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Draw pins + main trip route + fit bounds once per ride stage
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    if (!activeRide) {
      fittedRideKeyRef.current = '';
      return;
    }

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
        color: isDark ? '#000000' : '#FFFFFF',
        weight: 7,
        opacity: 0.65,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(layer);
      L.polyline(tripLine, {
        color: isDark ? '#F5F5F2' : '#111111',
        weight: 4,
        opacity: 0.92,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(layer);
    }

    const fitKey = `${activeRide._id}:${activeRide.status}`;
    if (fittedRideKeyRef.current !== fitKey) {
      fittedRideKeyRef.current = fitKey;
      const isDesktop = window.innerWidth >= 1024;
      const pts = [];
      const curPos = livePosRef.current;
      if (activeRide.status === 'accepted') {
        pts.push(pCoords);
        if (curPos) pts.push([curPos.ltd, curPos.lng]);
        else if (activeRide.category !== 'rental') pts.push(dCoords);
      } else if (activeRide.status === 'ongoing') {
        if (curPos) pts.push([curPos.ltd, curPos.lng]);
        else pts.push(pCoords);
        if (activeRide.category !== 'rental') pts.push(dCoords);
      } else {
        pts.push(pCoords);
        if (activeRide.category !== 'rental') pts.push(dCoords);
      }
      if (pts.length >= 2) {
        const b = L.latLngBounds(pts);
        map.fitBounds(b, {
          paddingTopLeft: isDesktop ? [450, 90] : [44, 84],
          paddingBottomRight: isDesktop ? [60, 70] : [44, 210],
          maxZoom: smartMaxZoom(b),
          animate: true,
          duration: 0.45,
        });
      }
    }
  }, [activeRide, liveRoute, isDark]);

  // Road-hugging live green approach route during accepted stage (throttled)
  useEffect(() => {
    const layer = approachLayerRef.current;
    const trailLayer = trailLayerRef.current;
    if (!layer || !trailLayer) return;

    if (!activeRide || livePosLat == null || livePosLng == null) {
      layer.clearLayers();
      trailLayer.clearLayers();
      trailCoordsRef.current = [];
      trailStageRef.current = '';
      return;
    }

    const stageKey = `${activeRide._id}:${activeRide.status}`;
    if (trailStageRef.current !== stageKey) {
      trailStageRef.current = stageKey;
      trailCoordsRef.current = [];
      trailLayer.clearLayers();
    }

    if (activeRide.status === 'accepted' || activeRide.status === 'ongoing') {
      const pt = [livePosLat, livePosLng];
      const trail = trailCoordsRef.current;
      const last = trail[trail.length - 1];
      if (!last || haversineMeters(last, pt) >= 2) {
        trail.push(pt);
        if (trail.length > 200) trail.shift();
      }
      trailLayer.clearLayers();
      if (trail.length >= 2) {
        L.polyline(trail, {
          color: activeRide.status === 'ongoing' ? '#15803D' : '#0F766E',
          weight: 4,
          opacity: 0.65,
          dashArray: activeRide.status === 'ongoing' ? undefined : '2, 7',
          lineCap: 'round',
        }).addTo(trailLayer);
      }
    }

    if (activeRide.status !== 'accepted') {
      layer.clearLayers();
      return;
    }
    const pCoords =
      activeRide.pickupPlace?.coords?.length === 2
        ? activeRide.pickupPlace.coords
        : [28.6315, 77.2167];
    const from = [livePosLat, livePosLng];

    const draw = (pts) => {
      layer.clearLayers();
      if (pts?.length >= 2) {
        L.polyline(pts, {
          color: '#FFFFFF',
          weight: 7,
          opacity: 0.7,
          lineCap: 'round',
        }).addTo(layer);
        L.polyline(pts, {
          color: '#15803D',
          weight: 4,
          dashArray: '8, 7',
          className: 'rf-route-dash',
          lineCap: 'round',
        }).addTo(layer);
      }
    };

    const cache = approachCacheRef.current;
    const now = Date.now();
    const movedM = cache.lastPos ? haversineMeters(cache.lastPos, from) : Infinity;
    const shouldFetch = cache.key !== activeRide._id || (movedM >= 80 && now - cache.lastAt >= 6000);

    if (!shouldFetch && cache.path) {
      draw(cache.path);
      return;
    }

    draw(buildSmoothRoute(from, pCoords, 14));
    let cancelled = false;
    if (shouldFetch) {
      cache.key = activeRide._id;
      cache.lastPos = from;
      cache.lastAt = now;
      captainApi
        .getRoute(from, pCoords)
        .then((res) => {
          if (cancelled || activeRideStatusRef.current !== 'accepted') return;
          if (Array.isArray(res.data?.path) && res.data.path.length >= 2) {
            cache.path = res.data.path;
            draw(res.data.path);
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [activeRide, livePosLat, livePosLng]);

  // Smooth 60fps top-down rotating vehicle marker matching captain's vehicle type
  useEffect(() => {
    const map = mapRef.current;
    if (!map || livePosLat == null || livePosLng == null) return;

    const target = [livePosLat, livePosLng];
    const anim = animRef.current;

    if (!captainMarkerRef.current) {
      const initHeading = Number.isFinite(livePosHeading) ? livePosHeading : anim.heading;
      captainMarkerRef.current = L.marker(target, {
        icon: L.divIcon(buildVehicleDivIcon({ type: vehicleType, heading: initHeading, isDark })),
        zIndexOffset: 900,
      }).addTo(map);
      anim.pos = target;
      anim.heading = initHeading;
      anim.isDark = isDark;
      anim.vehicleType = vehicleType;
      // Immediately center on driver's real location (prevents staying stuck on Delhi fallback)
      if (!activeRide && followMe) {
        map.setView(target, 16, { animate: true });
      } else if (followMe) {
        panToVisibleCaptain(map, target);
      }
      return;
    }

    if (anim.isDark !== isDark || anim.vehicleType !== vehicleType) {
      captainMarkerRef.current.setIcon(
        L.divIcon(buildVehicleDivIcon({ type: vehicleType, heading: anim.heading, isDark }))
      );
      anim.isDark = isDark;
      anim.vehicleType = vehicleType;
    }

    const startPos = anim.pos || target;
    const distM = haversineMeters(startPos, target);
    if (distM < 0.5) return;

    const startHdg = anim.heading || 0;
    const rawHdg =
      Number.isFinite(livePosHeading) && livePosHeading > 0
        ? livePosHeading
        : computeBearing(startPos, target);
    const targetHdg = shortestAngle(startHdg, rawHdg);
    const duration = Math.min(1800, Math.max(650, distM * 18));

    if (anim.raf) cancelAnimationFrame(anim.raf);
    const startTime = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const lat = startPos[0] + (target[0] - startPos[0]) * eased;
      const lng = startPos[1] + (target[1] - startPos[1]) * eased;
      const hdg = startHdg + (targetHdg - startHdg) * eased;
      anim.pos = [lat, lng];
      anim.heading = hdg;
      captainMarkerRef.current?.setLatLng([lat, lng]);
      const rotEl = captainMarkerRef.current?.getElement()?.querySelector('.rf-vehicle-rot');
      if (rotEl) rotEl.style.transform = `rotate(${hdg.toFixed(1)}deg)`;
      if (t < 1) anim.raf = requestAnimationFrame(step);
      else anim.raf = null;
    };
    anim.raf = requestAnimationFrame(step);

    if (followMe) {
      panToVisibleCaptain(map, target);
    }
  }, [livePosLat, livePosLng, livePosHeading, vehicleType, isDark, followMe, activeRide]);

  return (
    <div className="relative w-full h-full">
      <div ref={elRef} className="w-full h-full" />
      <div className="absolute right-4 top-20 lg:top-auto lg:bottom-8 z-[450] flex flex-col gap-2">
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
          onClick={() => {
            setFollowMe(true);
            if (livePos) mapRef.current?.flyTo([livePos.ltd, livePos.lng], 16, { duration: 0.45 });
          }}
          aria-label="Follow my location"
          title={followMe ? 'Following your location' : 'Recenter & follow'}
          className={`w-9 h-9 rounded-xl border shadow-card flex items-center justify-center transition-colors ${
            followMe ? 'bg-transit text-white border-transparent' : 'rf-panel hover:bg-[var(--bg-stone)]'
          }`}
        >
          {followMe ? <Navigation className="w-4 h-4" /> : <Crosshair className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
