import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Plus, Minus, MapPin, Navigation } from 'lucide-react';
import { DEFAULT_CENTER } from '../../data/catalog';
import { interpolateAlongPath, buildSmoothRoute } from '../../utils/fareEngine';
import {
  buildVehicleDivIcon,
  computeBearing,
  haversineMeters,
  shortestAngle,
} from '../../utils/mapVehicleIcons';
import { riderApi, getStoredRiderToken } from '../../services/api';
import { useRiderStore } from '../../context/RiderStoreContext';

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function smartMaxZoomForBounds(bounds) {
  if (!bounds?.isValid?.()) return 15;
  const distM = haversineMeters(
    [bounds.getSouthWest().lat, bounds.getSouthWest().lng],
    [bounds.getNorthEast().lat, bounds.getNorthEast().lng]
  );
  if (distM < 450) return 18;
  if (distM < 1500) return 17;
  return 15;
}

function panToVisible(map, targetLatLng, previewOnly) {
  if (!map || !targetLatLng) return;
  const z = map.getZoom();
  const pt = map.project(targetLatLng, z);
  const isDesktop = window.innerWidth >= 1024;
  // Shift camera target so the vehicle sits cleanly inside the unobstructed map area
  const offsetX = isDesktop && !previewOnly ? -210 : 0;
  const offsetY = !isDesktop && !previewOnly ? Math.round(window.innerHeight * 0.27) : 0;
  const shifted = map.unproject(pt.add([offsetX, offsetY]), z);
  map.panTo(shifted, { animate: true, duration: 0.65 });
}

function formatShortDist(distKm, distM) {
  const m = Number.isFinite(distM) ? distM : Number.isFinite(distKm) ? Math.round(distKm * 1000) : null;
  if (m == null) return '';
  return m < 1000 ? `${m} m` : `${(m / 1000).toFixed(2)} km`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pinMarkerHtml(kind, labelText = '', isPulse = false) {
  const safeLabel = escapeHtml(labelText);
  const isPickup = kind === 'pickup';
  const isStop = kind === 'stop';
  const dot = isPickup
    ? `<div style="width:14px;height:14px;border-radius:999px;background:#15803D;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.28);"></div>`
    : isStop
    ? `<div style="width:12px;height:12px;border-radius:3px;background:#D97706;border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.25);"></div>`
    : `<div style="width:14px;height:14px;border-radius:3px;background:#111111;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.28);"></div>`;

  const pulse = isPulse
    ? `<div class="rf-pulse-ring" style="position:absolute;top:50%;left:50%;width:24px;height:24px;border-radius:999px;border:2px solid #15803D;"></div>`
    : '';

  const chip = safeLabel
    ? `<div style="
        position:absolute;bottom:22px;left:50%;transform:translateX(-50%);
        white-space:nowrap;
        background:#111111;color:#FFFFFF;
        font-family:'Plus Jakarta Sans',sans-serif;
        font-size:11px;font-weight:700;
        padding:3px 8px;border-radius:7px;
        box-shadow:0 6px 18px rgba(0,0,0,0.22);
      ">${safeLabel}</div>`
    : '';

  return `<div style="position:relative;width:16px;height:16px;display:flex;align-items:center;justify-content:center;">${pulse}${chip}${dot}</div>`;
}

export default function RideFlowMap({
  className = '',
  showControls = true,
  previewOnly = false,
  previewPickup = null,
  previewDest = null,
}) {
    const {
    theme,
    rideCategory,
    pickup,
    setPickup,
    destination,
    effectiveDestination,
    setDestination,
    stops,
    routePath,
    routeInfo,
    bookingStage,
    activeRide,
    nearbyCaptains,
    liveCaptainLocation,
    lastMovedCaptain,
    pinMode,
    setPinMode,
    toast,
  } = useRiderStore();

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const approachLayerRef = useRef(null);
  const trailLayerRef = useRef(null);
  const trailCoordsRef = useRef([]);
  const approachCacheRef = useRef({ key: '', lastPos: null, lastAt: 0, path: null });
  const markersLayerRef = useRef(null);
  const vehiclesLayerRef = useRef(null);
  const nearbyMarkersRef = useRef(new Map());
  const captainMarkerRef = useRef(null);
  const captainAnimRef = useRef({
    raf: null,
    current: null,
    heading: 0,
    rideId: null,
    isDark: false,
    vehicleType: '',
    hasBadge: false,
  });
  const fittedKeyRef = useRef('');
  const trailStageRef = useRef('');
  const liveCaptainLocRef = useRef(null);
  const activeRideStatusRef = useRef(null);
  const initialCenterRef = useRef(pickup?.coords || DEFAULT_CENTER);

  const activeRideId = activeRide?._id || null;
  const activeRideStatus = activeRide?.status || null;
  const activeRideHasCaptain = Boolean(activeRide?.captain);
  const activeRideProgress = activeRide?.progress || 0;
  const activeRideVehicleId = activeRide?.vehicleId || 'go';
  const activeRideRoutePath = activeRide?.routePath || null;
  const activePickupApproach = activeRide?.pickupApproach || null;
  const activeRideCategory = activeRide?.category || null;
  const activePickupCoords = activeRide?.pickup?.coords || null;
  const activeDestCoords = activeRide?.destination?.coords || null;
  const activePickupLat = activePickupCoords?.[0] ?? null;
  const activePickupLng = activePickupCoords?.[1] ?? null;
  const activeDestLat = activeDestCoords?.[0] ?? null;
  const activeDestLng = activeDestCoords?.[1] ?? null;
  const pickupCoords = pickup?.coords || null;
  const liveLat = liveCaptainLocation?.location?.ltd ?? null;
  const liveLng = liveCaptainLocation?.location?.lng ?? null;
  const liveHeading = liveCaptainLocation?.heading ?? null;
  const liveEtaMin = liveCaptainLocation?.etaMin ?? null;
  const liveDistKm = liveCaptainLocation?.distanceKm ?? null;
  const liveDistM = liveCaptainLocation?.distanceM ?? null;
  const liveOffline = Boolean(liveCaptainLocation?.offline);

  const [activeRoadRoute, setActiveRoadRoute] = useState({ rideId: null, path: null });

  useEffect(() => {
    if (!activeRideId || activeRideCategory === 'rental') return undefined;
    if (activePickupLat == null || activePickupLng == null || activeDestLat == null || activeDestLng == null) {
      return undefined;
    }
    let cancelled = false;
    riderApi
      .getRoute([activePickupLat, activePickupLng], [activeDestLat, activeDestLng])
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.path) && res.data.path.length >= 2) {
          setActiveRoadRoute({ rideId: activeRideId, path: res.data.path });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeRideId, activeRideCategory, activePickupLat, activePickupLng, activeDestLat, activeDestLng]);

  useEffect(() => {
    setFollowCaptain(true);
  }, [activeRideId]);

  useEffect(() => {
    liveCaptainLocRef.current = liveLat != null && liveLng != null
      ? { ltd: liveLat, lng: liveLng }
      : activeRide?.captainLocation || null;
    activeRideStatusRef.current = activeRideStatus;
  }, [liveLat, liveLng, activeRide?.captainLocation, activeRideStatus]);
  const [tileError, setTileError] = useState(false);
  const [followCaptain, setFollowCaptain] = useState(true);

  const isDark = theme === 'dark';

  // Init Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const animState = captainAnimRef.current;
    const nearbyMarkers = nearbyMarkersRef.current;

    const map = L.map(mapContainerRef.current, {
      center: initialCenterRef.current,
      zoom: 13,
      zoomControl: false,
      attributionControl: true,
    });

    const tiles = L.tileLayer(OSM_TILES, {
      maxZoom: 19,
      className: 'rf-map-tiles',
      attribution: '&copy; OpenStreetMap contributors',
    });
    tiles.on('tileerror', () => setTileError(true));
    tiles.on('load', () => setTileError(false));
    tiles.addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tiles;
    routeLayerRef.current = L.layerGroup().addTo(map);
    approachLayerRef.current = L.layerGroup().addTo(map);
    trailLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    vehiclesLayerRef.current = L.layerGroup().addTo(map);

    const handleDragStart = () => setFollowCaptain(false);
    map.on('dragstart', handleDragStart);

    const resizeTimer = setTimeout(() => {
      if (mapRef.current === map) map.invalidateSize();
    }, 200);

    return () => {
      clearTimeout(resizeTimer);
      map.off('dragstart', handleDragStart);
      if (animState.raf) cancelAnimationFrame(animState.raf);
      nearbyMarkers.forEach((entry) => {
        if (entry.raf) cancelAnimationFrame(entry.raf);
      });
      nearbyMarkers.clear();
      captainMarkerRef.current = null;
      map.stop();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Tiles stay on free OSM with CSS monochrome filter for light/dark themes (no reload flicker!)

  // Pin-on-map click listener
  useEffect(() => {
    const map = mapRef.current;
    if (!map || previewOnly) return;

    const handleClick = (e) => {
      if (!pinMode) return;
      const { lat, lng } = e.latlng;
      const mode = pinMode;
      const customPlace = {
        id: `pin-${Date.now()}`,
        name: mode === 'pickup' ? 'Pinned Pickup' : 'Pinned Drop-off',
        address: `${lat.toFixed(4)}, ${lng.toFixed(4)} · Resolving address…`,
        area: 'Custom Pin',
        coords: [lat, lng],
      };
      if (mode === 'pickup') {
        setPickup(customPlace);
        toast('Pickup pin updated on map', 'transit');
      } else {
        setDestination(customPlace);
        toast('Drop-off pin set on map', 'transit');
      }
      setPinMode(null);
      if (getStoredRiderToken()) {
        riderApi
          .reverseGeocode(lat, lng)
          .then((res) => {
            const p = res.data;
            if (!p?.name) return;
            const resolved = { ...customPlace, name: p.name, address: p.address, area: p.area || 'GPS Pin' };
            if (mode === 'pickup') setPickup(resolved);
            else setDestination(resolved);
          })
          .catch(() => {});
      }
    };

    map.on('click', handleClick);
    const containerEl = mapContainerRef.current;
    if (containerEl) {
      containerEl.style.cursor = pinMode ? 'crosshair' : 'grab';
    }
    return () => {
      map.off('click', handleClick);
      if (containerEl) {
        containerEl.style.cursor = 'grab';
      }
    };
  }, [pinMode, setPickup, setDestination, setPinMode, toast, previewOnly]);

  // Draw route & markers (without wiping live approach line or fighting user zoom)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !routeLayerRef.current || !markersLayerRef.current) return;

    routeLayerRef.current.clearLayers();
    markersLayerRef.current.clearLayers();

    const showPulse =
      bookingStage === 'matching' ||
      activeRide?.status === 'arriving' ||
      (previewOnly && !destination && !activeRide);

    // Preview route on landing page syncs with landing dropdowns
    const isPreviewSample = previewOnly && !destination && !activeRide;
    const isRental = !previewOnly && !activeRide && rideCategory === 'rental';
    const effectivePickup = previewOnly && previewPickup ? previewPickup : pickup;
    const effectiveDest = previewOnly && previewDest ? previewDest : (isRental ? null : effectiveDestination);
    const previewDestCoords = previewDest?.coords || [28.6129, 77.2295];
    const previewPath = isPreviewSample
      ? buildSmoothRoute([effectivePickup?.coords || DEFAULT_CENTER, previewDestCoords])
      : [];

    // Pickup marker (hide pill label when Sarathi car is right beside pickup so pills never collide)
    if (effectivePickup?.coords) {
      const carCloseToPickup =
        activeRide?.status === 'arriving' && Number.isFinite(liveDistM) && liveDistM < 180;
      const pickupLabel = carCloseToPickup
        ? ''
        : activeRide?.status === 'arriving'
        ? activeRide.etaToPickupMin > 0
          ? `Pickup · ${activeRide.etaToPickupMin}m`
          : 'Pickup'
        : activeRide?.status === 'arrived'
        ? 'Sarathi is here'
        : effectivePickup.name.length > 18
        ? effectivePickup.name.slice(0, 17) + '…'
        : effectivePickup.name;

      L.marker(effectivePickup.coords, {
        icon: L.divIcon({
          className: '',
          html: pinMarkerHtml('pickup', effectiveDest || isPreviewSample ? pickupLabel : '', showPulse),
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
      }).addTo(markersLayerRef.current);
    }

    // Intermediate stops
    stops.forEach((s, idx) => {
      if (!s?.coords) return;
      L.marker(s.coords, {
        icon: L.divIcon({
          className: '',
          html: pinMarkerHtml('stop', `Stop ${idx + 1}`, false),
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        }),
      }).addTo(markersLayerRef.current);
    });

    // Destination marker + route polyline (always prefer real road-hugging OSRM route!)
    const hasLiveActiveRoute = activeRoadRoute.rideId === activeRideId && activeRoadRoute.path?.length >= 2;
    const activeRoute = previewOnly && previewPickup && previewDest
      ? buildSmoothRoute([previewPickup.coords, previewDest.coords])
      : activeRideId
      ? hasLiveActiveRoute
        ? activeRoadRoute.path
        : !isRental && routePath.length >= 2
        ? routePath
        : activeRide?.routePath || []
      : !isRental && routePath.length
      ? routePath
      : previewPath;
    if (effectiveDest?.coords && !previewOnly) {
      const carCloseToDest =
        activeRide?.status === 'ongoing' && Number.isFinite(liveDistM) && liveDistM < 450;
      const dropShort = effectiveDest.name.length > 16 ? effectiveDest.name.slice(0, 15) + '…' : effectiveDest.name;
      const distVal = activeRide?.distanceKm ?? routeInfo.distanceKm;
      const dropLabel = carCloseToDest ? '' : `${dropShort} · ${distVal} km`;
      L.marker(effectiveDest.coords, {
        icon: L.divIcon({
          className: '',
          html: pinMarkerHtml('destination', dropLabel, false),
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
      }).addTo(markersLayerRef.current);
    } else if (previewOnly && effectiveDest?.coords) {
      L.marker(effectiveDest.coords, {
        icon: L.divIcon({
          className: '',
          html: pinMarkerHtml('destination', effectiveDest.name, false),
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
      }).addTo(markersLayerRef.current);
    } else if (isPreviewSample) {
      L.marker(previewDestCoords, {
        icon: L.divIcon({
          className: '',
          html: pinMarkerHtml('destination', 'India Gate · 3.1 km', false),
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
      }).addTo(markersLayerRef.current);
    }

    if (activeRoute.length >= 2) {
      // Subtle under-stroke for contrast
      L.polyline(activeRoute, {
        color: isDark ? '#000000' : '#FFFFFF',
        weight: 8,
        opacity: 0.7,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(routeLayerRef.current);

      L.polyline(activeRoute, {
        color: isDark ? '#F5F5F2' : '#111111',
        weight: 4,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(routeLayerRef.current);
    }

    // Fit bounds only when the ride stage or route actually changes (never fights user zoom!)
    const isDesktop = window.innerWidth >= 1024;
    const capLoc = liveCaptainLocRef.current;
    const routeKey = activeRoute.length >= 2
      ? `${activeRoute[0][0].toFixed(3)},${activeRoute[0][1].toFixed(3)}->${activeRoute[activeRoute.length - 1][0].toFixed(3)},${activeRoute[activeRoute.length - 1][1].toFixed(3)}`
      : pickup?.coords
      ? `${pickup.coords[0].toFixed(3)},${pickup.coords[1].toFixed(3)}`
      : 'none';
    const fitKey = `${activeRideId || 'idle'}:${activeRideStatus || bookingStage}:${routeKey}`;

    if (fittedKeyRef.current !== fitKey) {
      fittedKeyRef.current = fitKey;
      if (activeRideStatus === 'arriving' && pickup?.coords && (capLoc || activePickupApproach?.length >= 2)) {
        const pts = capLoc ? [[capLoc.ltd, capLoc.lng], pickup.coords] : [...activePickupApproach, pickup.coords];
        const b = L.latLngBounds(pts);
        map.fitBounds(b, {
          paddingTopLeft: isDesktop && !previewOnly ? [460, 110] : [60, 100],
          paddingBottomRight: [60, isDesktop ? 80 : 300],
          maxZoom: smartMaxZoomForBounds(b),
          animate: true,
          duration: 0.55,
        });
      } else if (activeRoute.length >= 2) {
        const pts = capLoc && activeRideStatus === 'ongoing' ? [...activeRoute, [capLoc.ltd, capLoc.lng]] : activeRoute;
        const b = L.latLngBounds(pts);
        map.fitBounds(b, {
          paddingTopLeft: isDesktop && !previewOnly ? [460, 100] : [50, 90],
          paddingBottomRight: [60, isDesktop ? 80 : 280],
          maxZoom: smartMaxZoomForBounds(b),
          animate: true,
          duration: 0.55,
        });
      } else if (pickup?.coords) {
        map.setView(pickup.coords, 15, { animate: true });
      }
    }
  }, [
    pickup,
    destination,
    stops,
    routePath,
    routeInfo.distanceKm,
    rideCategory,
    effectiveDestination,
    bookingStage,
    activeRide,
    activeRideId,
    activeRideStatus,
    activeRoadRoute,
    activePickupApproach,
    liveDistM,
    isDark,
    previewOnly,
    previewPickup,
    previewDest,
  ]);

  // Dynamically draw road-hugging live green approach route (arriving) & breadcrumb trail (arriving + ongoing)
  useEffect(() => {
    const approachLayer = approachLayerRef.current;
    const trailLayer = trailLayerRef.current;
    if (!approachLayer || !trailLayer) return undefined;

    if (!activeRideId || activeRideStatus === 'pending' || activeRideStatus === 'completed') {
      approachLayer.clearLayers();
      trailLayer.clearLayers();
      trailCoordsRef.current = [];
      trailStageRef.current = '';
      approachCacheRef.current = { key: '', lastPos: null, lastAt: 0, path: null };
      return undefined;
    }

    const stageKey = `${activeRideId}:${activeRideStatus}`;
    if (trailStageRef.current !== stageKey) {
      trailStageRef.current = stageKey;
      trailCoordsRef.current = [];
      trailLayer.clearLayers();
    }

    const livePt = liveLat != null && liveLng != null ? [liveLat, liveLng] : null;
    if (livePt && (activeRideStatus === 'arriving' || activeRideStatus === 'ongoing')) {
      const trail = trailCoordsRef.current;
      const last = trail[trail.length - 1];
      if (!last || haversineMeters(last, livePt) >= 2) {
        trail.push(livePt);
        if (trail.length > 200) trail.shift();
      }
      trailLayer.clearLayers();
      if (trail.length >= 2) {
        L.polyline(trail, {
          color: activeRideStatus === 'ongoing' ? '#15803D' : '#0F766E',
          weight: activeRideStatus === 'ongoing' ? 5 : 4,
          opacity: activeRideStatus === 'ongoing' ? 0.78 : 0.55,
          dashArray: activeRideStatus === 'ongoing' ? undefined : '2, 7',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(trailLayer);
      }
    }

    if (activeRideStatus !== 'arriving' || !pickupCoords) {
      approachLayer.clearLayers();
      return undefined;
    }

    const drawApproach = (pts) => {
      approachLayer.clearLayers();
      if (pts?.length >= 2) {
        L.polyline(pts, {
          color: '#FFFFFF',
          weight: 7,
          opacity: 0.7,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(approachLayer);
        L.polyline(pts, {
          color: '#15803D',
          weight: 4,
          dashArray: '8, 7',
          opacity: 0.95,
          className: 'rf-route-dash',
          lineCap: 'round',
        }).addTo(approachLayer);
      }
    };

    if (!livePt) {
      drawApproach(activePickupApproach);
      return undefined;
    }

    // Immediate curved update so line never lags while OSRM/Google street route fetches
    const cache = approachCacheRef.current;
    const now = Date.now();
    const movedM = cache.lastPos ? haversineMeters(cache.lastPos, livePt) : Infinity;
    const shouldFetch =
      getStoredRiderToken() &&
      (cache.key !== activeRideId || (movedM >= 80 && now - cache.lastAt >= 6000));

    if (!shouldFetch && cache.path) {
      drawApproach(cache.path);
      return undefined;
    }

    drawApproach(buildSmoothRoute([livePt, pickupCoords], 14));
    let cancelled = false;
    if (shouldFetch) {
      cache.key = activeRideId;
      cache.lastPos = livePt;
      cache.lastAt = now;
      riderApi
        .getRoute(livePt, pickupCoords)
        .then((res) => {
          if (cancelled || activeRideStatusRef.current !== 'arriving') return;
          if (Array.isArray(res.data?.path) && res.data.path.length >= 2) {
            cache.path = res.data.path;
            drawApproach(res.data.path);
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [activeRideId, activeRideStatus, activePickupApproach, pickupCoords, liveLat, liveLng]);

  // Uber / Ola / Rapido silky 60fps glide + shortest-angle top-down vehicle rotation + ETA chip
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!activeRideId || activeRideStatus === 'completed' || activeRideStatus === 'pending' || !activeRideHasCaptain) {
      if (captainAnimRef.current.raf) cancelAnimationFrame(captainAnimRef.current.raf);
      captainAnimRef.current.current = null;
      captainAnimRef.current.heading = 0;
      captainAnimRef.current.rideId = null;
      if (captainMarkerRef.current) {
        map.removeLayer(captainMarkerRef.current);
        captainMarkerRef.current = null;
      }
      return;
    }

    const hasLivePt = liveLat != null && liveLng != null;
    const targetPos = hasLivePt
      ? [liveLat, liveLng]
      : activeRideStatus === 'arriving'
      ? interpolateAlongPath(activePickupApproach, activeRideProgress)
      : activeRideStatus === 'arrived'
      ? activePickupCoords || pickupCoords
      : interpolateAlongPath(activeRideRoutePath, activeRideProgress);
    if (!targetPos) return;

    const shortDist = formatShortDist(liveDistKm, liveDistM);
    const badgeText =
      liveOffline
        ? 'Reconnecting…'
        : activeRideStatus === 'arrived'
        ? 'Here'
        : liveEtaMin != null && liveEtaMin > 0
        ? `${liveEtaMin} min${shortDist ? ` · ${shortDist}` : ''}`
        : shortDist
        ? `LIVE · ${shortDist}`
        : hasLivePt
        ? 'LIVE'
        : '';

    const prevPos = captainAnimRef.current.current;
    const rawHeading =
      Number.isFinite(liveHeading) && liveHeading > 0
        ? liveHeading
        : prevPos && haversineMeters(prevPos, targetPos) >= 2
        ? computeBearing(prevPos, targetPos)
        : captainAnimRef.current.heading || 0;

    const targetHeading = shortestAngle(captainAnimRef.current.heading || 0, rawHeading);
    const vType = activeRideVehicleId || 'go';
    const hasBadge = Boolean(badgeText);

    const iconSpec = buildVehicleDivIcon({
      type: vType,
      heading: targetHeading,
      isDark,
      isActive: true,
      badgeText,
    });

    if (!captainMarkerRef.current || captainAnimRef.current.rideId !== activeRideId) {
      if (captainMarkerRef.current) map.removeLayer(captainMarkerRef.current);
      captainMarkerRef.current = L.marker(targetPos, {
        icon: L.divIcon(iconSpec),
        zIndexOffset: 900,
      }).addTo(map);
      captainAnimRef.current.current = targetPos;
      captainAnimRef.current.heading = targetHeading;
      captainAnimRef.current.rideId = activeRideId;
      captainAnimRef.current.isDark = isDark;
      captainAnimRef.current.vehicleType = vType;
      captainAnimRef.current.hasBadge = hasBadge;
      if (followCaptain && hasLivePt) {
        panToVisible(map, targetPos, previewOnly);
      }
      return;
    }

    // Update theme/vehicle/chip cleanly without resetting active glide
    if (
      captainAnimRef.current.isDark !== isDark ||
      captainAnimRef.current.vehicleType !== vType ||
      captainAnimRef.current.hasBadge !== hasBadge
    ) {
      captainMarkerRef.current.setIcon(L.divIcon(iconSpec));
      captainAnimRef.current.isDark = isDark;
      captainAnimRef.current.vehicleType = vType;
      captainAnimRef.current.hasBadge = hasBadge;
    } else if (hasBadge) {
      const chip = captainMarkerRef.current.getElement()?.querySelector('.rf-eta-chip');
      if (chip) chip.textContent = badgeText;
    }

    const startPos = captainAnimRef.current.current || targetPos;
    const startHeading = captainAnimRef.current.heading || 0;
    const distM = haversineMeters(startPos, targetPos);
    const duration = Math.min(1800, Math.max(650, distM * 18));
    const startTime = performance.now();

    if (captainAnimRef.current.raf) cancelAnimationFrame(captainAnimRef.current.raf);

    if (distM >= 0.5) {
      const step = (now) => {
        const t = Math.min(1, (now - startTime) / duration);
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const lat = startPos[0] + (targetPos[0] - startPos[0]) * eased;
        const lng = startPos[1] + (targetPos[1] - startPos[1]) * eased;
        const hdg = startHeading + (targetHeading - startHeading) * eased;

        captainAnimRef.current.current = [lat, lng];
        captainAnimRef.current.heading = hdg;
        captainMarkerRef.current?.setLatLng([lat, lng]);
        const rotEl = captainMarkerRef.current?.getElement()?.querySelector('.rf-vehicle-rot');
        if (rotEl) rotEl.style.transform = `rotate(${hdg.toFixed(1)}deg)`;

        if (t < 1) {
          captainAnimRef.current.raf = requestAnimationFrame(step);
        } else {
          captainAnimRef.current.raf = null;
        }
      };
      captainAnimRef.current.raf = requestAnimationFrame(step);
    }

    if (followCaptain && hasLivePt && distM >= 1) {
      panToVisible(map, targetPos, previewOnly);
    }
  }, [
    liveLat,
    liveLng,
    liveHeading,
    liveEtaMin,
    liveDistKm,
    liveDistM,
    liveOffline,
    activeRideId,
    activeRideStatus,
    activeRideHasCaptain,
    activeRideProgress,
    activeRideVehicleId,
    activeRideRoutePath,
    activePickupApproach,
    activePickupCoords,
    pickupCoords,
    followCaptain,
    previewOnly,
    isDark,
  ]);

  // Idle home screen Uber-style rotating top-down fleet vehicles gliding smoothly via setLatLng
  useEffect(() => {
    const layer = vehiclesLayerRef.current;
    if (!layer) return;

    const shouldHide = Boolean(activeRide) || (!previewOnly && rideCategory === 'outstation');
    if (shouldHide) {
      nearbyMarkersRef.current.forEach((entry) => {
        if (entry.raf) cancelAnimationFrame(entry.raf);
        layer.removeLayer(entry.marker);
      });
      nearbyMarkersRef.current.clear();
      return;
    }

    const activeIds = new Set();
    (nearbyCaptains || [])
      .filter((c) => c.location?.ltd != null && c.location?.lng != null)
      .forEach((c) => {
        const id = String(c._id);
        activeIds.add(id);
        const target = [c.location.ltd, c.location.lng];
        const vType = c.vehicle?.vehicleType || 'go';
        const existing = nearbyMarkersRef.current.get(id);

        if (!existing) {
          const initialHeading = Number.isFinite(c.heading) ? c.heading : 0;
          const marker = L.marker(target, {
            interactive: false,
            icon: L.divIcon(
              buildVehicleDivIcon({ type: vType, heading: initialHeading, isDark, isActive: false })
            ),
          }).addTo(layer);
          nearbyMarkersRef.current.set(id, { marker, pos: target, heading: initialHeading, raf: null, isDark });
          return;
        }

        if (existing.isDark !== isDark) {
          existing.marker.setIcon(
            L.divIcon(buildVehicleDivIcon({ type: vType, heading: existing.heading, isDark, isActive: false }))
          );
          existing.isDark = isDark;
        }

        const [sLat, sLng] = existing.pos;
        const distM = haversineMeters([sLat, sLng], target);
        if (distM < 1) return;

        const rawHdg =
          Number.isFinite(c.heading) && c.heading > 0
            ? c.heading
            : computeBearing([sLat, sLng], target);
        const startHdg = existing.heading || 0;
        const targetHdg = shortestAngle(startHdg, rawHdg);
        const duration = Math.min(1800, Math.max(700, distM * 18));

        if (existing.raf) cancelAnimationFrame(existing.raf);
        const start = performance.now();
        const step = (now) => {
          const t = Math.min(1, (now - start) / duration);
          const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const lat = sLat + (target[0] - sLat) * eased;
          const lng = sLng + (target[1] - sLng) * eased;
          const hdg = startHdg + (targetHdg - startHdg) * eased;
          existing.pos = [lat, lng];
          existing.heading = hdg;
          existing.marker.setLatLng([lat, lng]);
          const rotEl = existing.marker.getElement()?.querySelector('.rf-vehicle-rot');
          if (rotEl) rotEl.style.transform = `rotate(${hdg.toFixed(1)}deg)`;
          if (t < 1) {
            existing.raf = requestAnimationFrame(step);
          } else {
            existing.raf = null;
          }
        };
        existing.raf = requestAnimationFrame(step);
      });

    for (const [id, entry] of nearbyMarkersRef.current.entries()) {
      if (!activeIds.has(id)) {
        if (entry.raf) cancelAnimationFrame(entry.raf);
        layer.removeLayer(entry.marker);
        nearbyMarkersRef.current.delete(id);
      }
    }
  }, [isDark, activeRide, rideCategory, previewOnly, nearbyCaptains]);

  const handleTrackLiveCaptain = () => {
    const map = mapRef.current;
    if (!map) return;
    if (lastMovedCaptain?.location) {
      map.flyTo([lastMovedCaptain.location.ltd, lastMovedCaptain.location.lng], 16, { duration: 0.65 });
      toast('Centered on live moving Sarathi', 'transit');
      return;
    }
    const realCap = (nearbyCaptains || []).find((c) => c.location?.ltd != null && c.location?.lng != null);
    if (realCap) {
      map.flyTo([realCap.location.ltd, realCap.location.lng], 15, { duration: 0.65 });
    }
  };

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    if (pickup?.coords) {
      map.flyTo(pickup.coords, 14, { duration: 0.5 });
    }
  };

  return (
    <div className={`relative w-full h-full overflow-hidden ${className}`}>
      {/* Architectural offline fallback grid if tiles fail */}
      {tileError && (
        <div className="absolute inset-0 rf-bg-grid bg-[#F1F1ED] dark:bg-[#141412] z-0 pointer-events-none" />
      )}

      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Pin-on-map banner */}
      {pinMode && !previewOnly && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-[500] flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[var(--ink)] text-[var(--bg)] shadow-sheet text-xs font-semibold">
          <MapPin className="w-3.5 h-3.5 text-signal-dot" />
          Tap anywhere on map to set {pinMode}
          <button
            onClick={() => setPinMode(null)}
            className="ml-1 underline opacity-80 hover:opacity-100"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Map Floating Controls (right edge) */}
      {showControls && !previewOnly && (
        <div className="absolute right-4 top-20 lg:top-auto lg:bottom-8 z-[450] flex flex-col gap-2">
          <div className="flex flex-col rounded-xl rf-panel shadow-card overflow-hidden">
            <button
              onClick={() => mapRef.current?.zoomIn()}
              className="w-9 h-9 flex items-center justify-center text-[var(--ink)] hover:bg-[var(--bg-stone)] transition-colors border-b rf-divider"
              aria-label="Zoom in"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => mapRef.current?.zoomOut()}
              className="w-9 h-9 flex items-center justify-center text-[var(--ink)] hover:bg-[var(--bg-stone)] transition-colors"
              aria-label="Zoom out"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>
          <button
            onClick={handleRecenter}
            className="w-9 h-9 rounded-xl rf-panel shadow-card flex items-center justify-center text-[var(--ink)] hover:bg-[var(--bg-stone)] transition-colors"
            aria-label="Recenter map"
            title="Recenter on pickup"
          >
            <Crosshair className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Follow captain toggle visible on both mobile and desktop during active ride */}
      {showControls && !previewOnly && activeRide && activeRide.captain && (
        <button
          type="button"
          onClick={() => {
            setFollowCaptain((prev) => {
              const next = !prev;
              if (next && liveCaptainLocation?.location && mapRef.current) {
                panToVisible(
                  mapRef.current,
                  [liveCaptainLocation.location.ltd, liveCaptainLocation.location.lng],
                  previewOnly
                );
              }
              return next;
            });
          }}
          className={`inline-flex items-center gap-2 absolute top-16 left-4 lg:top-auto lg:left-auto lg:bottom-8 lg:right-16 z-[450] px-3 py-1.5 rounded-full border shadow-pill text-[11.5px] font-bold transition-colors ${
            followCaptain
              ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
              : 'rf-panel text-[var(--ink-soft)]'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${followCaptain ? 'bg-transit animate-pulse' : 'bg-[var(--ink-muted)]'}`} />
          {followCaptain ? 'Following Sarathi' : 'Follow Sarathi'}
        </button>
      )}
      {showControls && !previewOnly && !destination && !activeRide && (
        <button
          type="button"
          onClick={handleTrackLiveCaptain}
          className="flex items-center gap-2 absolute top-16 left-4 lg:top-auto lg:left-auto lg:bottom-8 lg:right-16 z-[450] px-3 py-1.5 rounded-full rf-panel shadow-pill text-[11px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)]"
          title="Jump to live Sarathi location"
        >
          <span className="inline-flex items-center gap-1.5">
            <Navigation className={`w-3 h-3 text-transit ${lastMovedCaptain ? 'animate-pulse' : ''}`} />
            {lastMovedCaptain
              ? 'Sarathi moving live · View'
              : `${nearbyCaptains?.length || 0} Sarathis online`}
          </span>
        </button>
      )}
    </div>
  );
}
