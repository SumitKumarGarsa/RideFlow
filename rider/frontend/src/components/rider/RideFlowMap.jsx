import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Plus, Minus, MapPin, Navigation } from 'lucide-react';
import { DEFAULT_CENTER } from '../../data/catalog';
import { interpolateAlongPath, buildSmoothRoute } from '../../utils/fareEngine';
import { useRiderStore } from '../../context/RiderStoreContext';

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function vehicleMarkerHtml(type, isActiveCaptain = false, isDark = false, heading = 0) {
  const bg = isActiveCaptain
    ? '#111111'
    : isDark
    ? '#262623'
    : '#FFFFFF';
  const stroke = isActiveCaptain
    ? '#FFFFFF'
    : type === 'ev'
    ? (isDark ? '#4ADE80' : '#15803D')
    : type === 'moto'
    ? (isDark ? '#FBBF24' : '#B45309')
    : isDark
    ? '#F5F5F2'
    : '#111111';
  const size = isActiveCaptain ? 40 : 30;
  const svg = isActiveCaptain
    ? `<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" style="transform:rotate(${heading}deg);transition:transform 280ms ease-out;"><path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/></svg>`
    : type === 'moto'
    ? `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="17.5" r="3"/><circle cx="18.5" cy="17.5" r="3"/><path d="M15 6h2l2 6.5M5.5 17.5l3-6h6l4 6M11 11.5L9.5 8H7"/></svg>`
    : type === 'auto'
    ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16V9a4 4 0 0 1 4-4h7l4 6v5H4Z"/><circle cx="7.5" cy="17.5" r="2"/><circle cx="16.5" cy="17.5" r="2"/><path d="M12 5v11"/></svg>`
    : type === 'ev'
    ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14v-5l-2.5-5H7.5L5 12v5Z"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/><path d="M12.5 9l-2 3.5h3l-1.5 3" stroke-width="1.9"/></svg>`
    : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16l2-6a2 2 0 0 1 2-1.5h8A2 2 0 0 1 18 10l2 6v2H4v-2Z"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/><path d="M6 12h12"/></svg>`;

  return `
    <div style="
      width:${size}px;height:${size}px;
      border-radius:999px;
      background:${bg};
      color:${stroke};
      border:${isActiveCaptain ? '2.5px solid #FFFFFF' : isDark ? '1px solid #3B3B36' : '1px solid #E2E2DC'};
      box-shadow:${isActiveCaptain ? '0 8px 22px rgba(0,0,0,0.38)' : '0 4px 12px rgba(0,0,0,0.14)'};
      display:flex;align-items:center;justify-content:center;
    ">
      ${svg}
    </div>
  `;
}

function pinMarkerHtml(kind, labelText = '', isPulse = false) {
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

  const chip = labelText
    ? `<div style="
        position:absolute;bottom:22px;left:50%;transform:translateX(-50%);
        white-space:nowrap;
        background:#111111;color:#FFFFFF;
        font-family:'Plus Jakarta Sans',sans-serif;
        font-size:11px;font-weight:700;
        padding:3px 8px;border-radius:7px;
        box-shadow:0 6px 18px rgba(0,0,0,0.22);
      ">${labelText}</div>`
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
    pinMode,
    setPinMode,
    toast,
  } = useRiderStore();

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const approachLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const vehiclesLayerRef = useRef(null);
  const captainMarkerRef = useRef(null);
  const captainAnimRef = useRef({ raf: null, current: null });
  const initialCenterRef = useRef(pickup?.coords || DEFAULT_CENTER);
  const [tileError, setTileError] = useState(false);
  const [followCaptain, setFollowCaptain] = useState(true);

  const isDark = theme === 'dark';

  // Init Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const animState = captainAnimRef.current;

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
    markersLayerRef.current = L.layerGroup().addTo(map);
    vehiclesLayerRef.current = L.layerGroup().addTo(map);

    const resizeTimer = setTimeout(() => {
      if (mapRef.current === map) map.invalidateSize();
    }, 200);

    return () => {
      clearTimeout(resizeTimer);
      if (animState.raf) cancelAnimationFrame(animState.raf);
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
      const customPlace = {
        id: `pin-${Date.now()}`,
        name: pinMode === 'pickup' ? 'Pinned Pickup' : 'Pinned Drop-off',
        address: `${lat.toFixed(4)}, ${lng.toFixed(4)} · Selected on map`,
        area: 'Custom Pin',
        coords: [lat, lng],
      };
      if (pinMode === 'pickup') {
        setPickup(customPlace);
        toast('Pickup pin updated on map', 'transit');
      } else {
        setDestination(customPlace);
        toast('Drop-off pin set on map', 'transit');
      }
      setPinMode(null);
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

  // Draw route, markers, and fit bounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !routeLayerRef.current || !markersLayerRef.current || !approachLayerRef.current) return;

    routeLayerRef.current.clearLayers();
    approachLayerRef.current.clearLayers();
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

    // Pickup marker
    if (effectivePickup?.coords) {
      const pickupLabel =
        activeRide?.status === 'arriving'
          ? activeRide.etaToPickupMin > 0
            ? `Pickup · ${activeRide.etaToPickupMin}m`
            : 'Pickup'
          : activeRide?.status === 'arrived'
          ? 'Captain is here'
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

    // Destination marker + route polyline
    const activeRoute = previewOnly && previewPickup && previewDest
      ? buildSmoothRoute([previewPickup.coords, previewDest.coords])
      : activeRide?.routePath?.length
      ? activeRide.routePath
      : !isRental && routePath.length
      ? routePath
      : previewPath;
    if (effectiveDest?.coords && !previewOnly) {
      const dropShort = effectiveDest.name.length > 16 ? effectiveDest.name.slice(0, 15) + '…' : effectiveDest.name;
      const distVal = activeRide?.distanceKm ?? routeInfo.distanceKm;
      const dropLabel = `${dropShort} · ${distVal} km`;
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

    // Captain approach leg (dashed transit green)
    if (activeRide?.status === 'arriving' && activeRide.pickupApproach?.length >= 2) {
      L.polyline(activeRide.pickupApproach, {
        color: '#15803D',
        weight: 3.5,
        dashArray: '7, 8',
        opacity: 0.95,
        className: 'rf-route-dash',
      }).addTo(approachLayerRef.current);
    }

    // Fit map cleanly with desktop left-panel padding
    const isDesktop = window.innerWidth >= 1024;
    if (activeRide?.status === 'arriving' && activeRide.pickupApproach?.length >= 2) {
      const b = L.latLngBounds([...activeRide.pickupApproach, pickup.coords]);
      map.fitBounds(b, {
        paddingTopLeft: isDesktop && !previewOnly ? [460, 100] : [50, 90],
        paddingBottomRight: [60, isDesktop ? 80 : 280],
        maxZoom: 15,
        animate: true,
        duration: 0.6,
      });
    } else if (activeRoute.length >= 2) {
      const b = L.latLngBounds(activeRoute);
      map.fitBounds(b, {
        paddingTopLeft: isDesktop && !previewOnly ? [460, 100] : [50, 90],
        paddingBottomRight: [60, isDesktop ? 80 : 280],
        maxZoom: 15,
        animate: true,
        duration: 0.6,
      });
    } else if (pickup?.coords) {
      map.setView(pickup.coords, 14, { animate: true });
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
    activeRide?.status,
    activeRide?.etaToPickupMin,
    activeRide?.distanceKm,
    isDark,
    previewOnly,
    previewPickup,
    previewDest,
  ]);

  // Smoothly glide & rotate active captain marker from live Socket.IO GPS packets
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!activeRide || activeRide.status === 'completed' || activeRide.status === 'pending' || !activeRide.captain) {
      if (captainAnimRef.current.raf) cancelAnimationFrame(captainAnimRef.current.raf);
      captainAnimRef.current.current = null;
      if (captainMarkerRef.current) {
        map.removeLayer(captainMarkerRef.current);
        captainMarkerRef.current = null;
      }
      return;
    }

    const targetPos = liveCaptainLocation?.location
      ? [liveCaptainLocation.location.ltd, liveCaptainLocation.location.lng]
      : activeRide.status === 'arriving'
      ? interpolateAlongPath(activeRide.pickupApproach, activeRide.progress || 0)
      : activeRide.status === 'arrived'
      ? activeRide.pickup.coords
      : interpolateAlongPath(activeRide.routePath, activeRide.progress || 0);

    const heading = liveCaptainLocation?.heading || 0;
    const icon = L.divIcon({
      className: '',
      html: vehicleMarkerHtml(activeRide.vehicleId, true, isDark, heading),
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });

    if (!captainMarkerRef.current) {
      captainMarkerRef.current = L.marker(targetPos, { icon, zIndexOffset: 900 }).addTo(map);
      captainAnimRef.current.current = targetPos;
      return;
    }

    captainMarkerRef.current.setIcon(icon);

    // Animate marker smoothly over ~580ms between consecutive GPS pings
    const startPos = captainAnimRef.current.current || targetPos;
    const startTime = performance.now();
    const duration = 580;

    if (captainAnimRef.current.raf) cancelAnimationFrame(captainAnimRef.current.raf);

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      const lat = startPos[0] + (targetPos[0] - startPos[0]) * eased;
      const lng = startPos[1] + (targetPos[1] - startPos[1]) * eased;
      captainAnimRef.current.current = [lat, lng];
      captainMarkerRef.current?.setLatLng([lat, lng]);
      if (t < 1) {
        captainAnimRef.current.raf = requestAnimationFrame(step);
      }
    };
    captainAnimRef.current.raf = requestAnimationFrame(step);

    if (followCaptain && liveCaptainLocation?.location) {
      map.panTo(targetPos, { animate: true, duration: 0.55 });
    }
  }, [
    liveCaptainLocation?.location?.ltd,
    liveCaptainLocation?.location?.lng,
    liveCaptainLocation?.heading,
    activeRide?.progress,
    activeRide?.status,
    activeRide?.vehicleId,
    followCaptain,
    isDark,
  ]);

  // Render strictly real MongoDB active captains (zero fake drifting markers!)
  useEffect(() => {
    const layer = vehiclesLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (activeRide || (!previewOnly && rideCategory === 'outstation')) return;

    (nearbyCaptains || [])
      .filter((c) => c.location?.ltd != null && c.location?.lng != null)
      .forEach((c) => {
        L.marker([c.location.ltd, c.location.lng], {
          interactive: false,
          icon: L.divIcon({
            className: '',
            html: vehicleMarkerHtml(c.vehicle?.vehicleType || 'go', false, isDark),
            iconSize: [30, 30],
            iconAnchor: [15, 15],
          }),
        }).addTo(layer);
      });
  }, [isDark, activeRide, rideCategory, previewOnly, nearbyCaptains]);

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

      {/* Compact legend pill on desktop bottom-right when idle OR Follow toggle during active ride */}
      {showControls && !previewOnly && activeRide && activeRide.captain && (
        <button
          type="button"
          onClick={() => setFollowCaptain((v) => !v)}
          className={`hidden lg:inline-flex items-center gap-2 absolute bottom-8 right-16 z-[450] px-3 py-1.5 rounded-full border shadow-pill text-[11.5px] font-bold transition-colors ${
            followCaptain
              ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
              : 'rf-panel text-[var(--ink-soft)]'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${followCaptain ? 'bg-transit animate-pulse' : 'bg-[var(--ink-muted)]'}`} />
          {followCaptain ? 'Following captain' : 'Follow captain'}
        </button>
      )}
      {showControls && !previewOnly && !destination && !activeRide && (
        <div className="hidden lg:flex items-center gap-3 absolute bottom-8 right-16 z-[400] px-3 py-1.5 rounded-full rf-panel shadow-pill text-[11px] font-medium text-[var(--ink-soft)]">
          <span className="inline-flex items-center gap-1.5">
            <Navigation className="w-3 h-3 text-transit" />
            {nearbyCaptains?.length || 0} captains online
          </span>
          <span className="w-px h-3 bg-[var(--line)]" />
          <span>Delhi NCR · Live</span>
        </div>
      )}
    </div>
  );
}
