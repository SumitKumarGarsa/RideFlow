import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { io } from 'socket.io-client';
import {
  PLACES,
  OUTSTATION_DESTINATIONS,
  RENTAL_PACKAGES,
  VEHICLE_FLEET,
  PAYMENT_METHODS,
} from '../data/catalog';
import {
  computeRouteMetrics,
  buildSmoothRoute,
  calculateFleetQuotes,
  calculateRentalQuotes,
  calculateOutstationQuotes,
  evaluatePromo,
} from '../utils/fareEngine';
import {
  API_BASE_URL,
  checkBackendHealth,
  getStoredRiderToken,
  setStoredRiderToken,
  riderApi,
} from '../services/api';

const RiderStoreContext = createContext(null);

function mapServerRideToUi(doc) {
  if (!doc) return null;
  const statusMap = {
    pending: 'pending',
    scheduled: 'scheduled',
    accepted: 'arriving',
    arrived: 'arrived',
    ongoing: 'ongoing',
    completed: 'completed',
    cancelled: 'cancelled',
  };
  const uiStatus = statusMap[doc.status] || doc.status;
  const pickupObj = doc.pickupPlace?.name
    ? doc.pickupPlace
    : { name: doc.pickup, address: doc.pickup, coords: PLACES[0].coords };
  const destObj = doc.destinationPlace?.name
    ? doc.destinationPlace
    : { name: doc.destination, address: doc.destination, coords: PLACES[1].coords };

  const pCoords = pickupObj.coords?.length === 2 ? pickupObj.coords : PLACES[0].coords;
  const dCoords = destObj.coords?.length === 2 ? destObj.coords : PLACES[1].coords;

  const cap = doc.captain
    ? {
        id: doc.captain._id || doc.captain.id,
        name: `${doc.captain.fullname?.firstname || ''} ${doc.captain.fullname?.lastname || ''}`.trim(),
        initials: `${doc.captain.fullname?.firstname?.[0] || ''}${doc.captain.fullname?.lastname?.[0] || ''}`.toUpperCase(),
        rating: doc.captain.rating || 0,
        trips: doc.captain.trips || 0,
        verified: true,
      }
    : null;

  const captainLocation =
    doc.captain?.location?.ltd != null && doc.captain?.location?.lng != null
      ? {
          ltd: doc.captain.location.ltd,
          lng: doc.captain.location.lng,
          heading: Number.isFinite(doc.captain.location.heading) ? doc.captain.location.heading : 0,
          accuracyM: doc.captain.location.accuracyM ?? null,
        }
      : null;

  const fleetMatch = VEHICLE_FLEET.find((v) => v.id === (doc.vehicleType || 'go'));

  const routePath =
    doc.category === 'rental'
      ? buildSmoothRoute([[pCoords[0] + 0.011, pCoords[1] - 0.013], pCoords], 14)
      : buildSmoothRoute([pCoords, dCoords]);

  const pickupApproach =
    captainLocation
      ? buildSmoothRoute([[captainLocation.ltd, captainLocation.lng], pCoords], 14)
      : [];

  return {
    id: doc.rideCode || doc._id,
    _id: doc._id,
    status: uiStatus,
    category: doc.category || 'daily',
    date: doc.createdAt
      ? new Date(doc.createdAt).toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
        })
      : '',
    pickup: { ...pickupObj, coords: pCoords },
    destination: { ...destObj, coords: dCoords },
    stops: doc.stops || [],
    routePath,
    pickupApproach,
    vehicleId: doc.vehicleType || 'go',
    vehicleName: fleetMatch?.name || doc.vehicleType,
    vehicle: doc.captain?.vehicle || null,
    captain: cap,
    captainLocation,
    distanceKm: Number(((doc.distance || 0) / 1000).toFixed(1)),
    durationMin: Math.max(1, Math.round((doc.duration || 600) / 60)),
    etaToPickupMin: uiStatus === 'arrived' ? 0 : null,
    baseFare: doc.baseFare || 0,
    distanceFare: doc.distanceFare || 0,
    timeFare: doc.timeFare || 0,
    stopFee: doc.stopFee || 0,
    driverAllowance: doc.driverAllowance || 0,
    insuranceFee: doc.insuranceFee || 0,
    discount: doc.discount || 0,
    tip: doc.tip || 0,
    fare: doc.fare || 0,
    co2SavedKg: doc.co2SavedKg || 0,
    paymentMethod: doc.paymentMethod || 'upi',
    note: doc.note || '',
    otp: doc.otp || '',
    progress: uiStatus === 'completed' || uiStatus === 'arrived' ? 1 : 0,
    rating: doc.rating || null,
    chatMessages: doc.chatMessages || [],
  };
}

export function RiderStoreProvider({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('rideflow_theme') || 'light');
  const [backendConnected, setBackendConnected] = useState(false);
  const [dbMode, setDbMode] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const [rider, setRider] = useState(null);
  const [savedPlaces, setSavedPlaces] = useState([]);
  const [tripHistory, setTripHistory] = useState([]);
  const [walletBalance, setWalletBalance] = useState(0);
  const [payLaterUsed, setPayLaterUsed] = useState(0);
  const [payLaterLimit, setPayLaterLimit] = useState(2000);
  const [transactions, setTransactions] = useState([]);
  const [trustedContacts, setTrustedContacts] = useState([]);
  const [passActive, setPassActive] = useState(false);
  const [preferences, setPreferences] = useState({
    quietRide: false,
    acOn: true,
    femalePreferred: false,
    petFriendly: false,
    rideInsurance: true,
    pinAlwaysOn: true,
    audioSafety: true,
    nightCheckIn: true,
  });

  const [nearbyCaptains, setNearbyCaptains] = useState([]);
  const [liveCaptainLocation, setLiveCaptainLocation] = useState(null);
  const [lastMovedCaptain, setLastMovedCaptain] = useState(null);
  const [activeRide, setActiveRide] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);

  // Booking workbench state
  const [rideCategory, setRideCategory] = useState('daily');
  const [rentalPackageId, setRentalPackageId] = useState(RENTAL_PACKAGES[1].id);
  const [outstationDest, setOutstationDest] = useState(OUTSTATION_DESTINATIONS[2]);
  const [outstationTripType, setOutstationTripType] = useState('oneway');
  const [outstationDays, setOutstationDays] = useState(2);
  const [pickup, setPickup] = useState(PLACES[0]);
  const [destination, setDestination] = useState(null);
  const [stops, setStops] = useState([]);
  const [bookingStage, setBookingStage] = useState('search');
  const [selectedVehicleId, setSelectedVehicleId] = useState('go');
  const [promoCode, setPromoCode] = useState('');
  const [rideNote, setRideNote] = useState('');
  const [rideForOther, setRideForOther] = useState({ enabled: false, name: '', phone: '' });
  const [scheduledAt, setScheduledAt] = useState(null);
  const [selectedPaymentId, setSelectedPaymentId] = useState('upi');
  const [pinMode, setPinMode] = useState(null);

  const [toasts, setToasts] = useState([]);
  const [liveRouteData, setLiveRouteData] = useState({ key: '', path: null, provider: null });
  const [callState, setCallState] = useState(null);
  const [isRecordingCall, setIsRecordingCall] = useState(false);
  const [recordingElapsed, setRecordingElapsed] = useState(0);
  const [lastCallRecording, setLastCallRecording] = useState(null);
  const socketRef = useRef(null);
  const activeRideCaptainIdRef = useRef(null);
  const activeRideIdRef = useRef(null);
  const lastLocationPacketAtRef = useRef(0);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const pendingOfferRef = useRef(null);
  const pendingIceRef = useRef([]);
  const mediaRecorderRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const audioCtxRef = useRef(null);
  const recordingStartedAtRef = useRef(0);
  const recordingTimerRef = useRef(null);
  const lastRecordingUrlRef = useRef(null);

  const toast = useCallback((message, tone = 'neutral') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3400);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    activeRideCaptainIdRef.current = activeRide?.captain?.id || null;
    activeRideIdRef.current = activeRide?._id || null;
  }, [activeRide?.captain?.id, activeRide?._id]);

  const stopCallRecording = useCallback(() => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore if already stopped
      }
    } else if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setIsRecordingCall(false);
  }, []);

  const clearCallRecording = useCallback(() => {
    if (lastRecordingUrlRef.current) {
      URL.revokeObjectURL(lastRecordingUrlRef.current);
      lastRecordingUrlRef.current = null;
    }
    setLastCallRecording(null);
  }, []);

  const startCallRecording = useCallback(() => {
    if (isRecordingCall) {
      stopCallRecording();
      return;
    }
    const localStream = localStreamRef.current;
    const remoteStream = remoteStreamRef.current;
    if (!localStream && !remoteStream) {
      toast('No active call audio to record', 'danger');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      toast('Audio recording is not supported in this browser', 'danger');
      return;
    }

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const destination = ctx.createMediaStreamDestination();
      if (localStream && localStream.getAudioTracks().length) {
        ctx.createMediaStreamSource(localStream).connect(destination);
      }
      if (remoteStream && remoteStream.getAudioTracks().length) {
        ctx.createMediaStreamSource(remoteStream).connect(destination);
      }
      audioCtxRef.current = ctx;

      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      const recorder = mimeType
        ? new MediaRecorder(destination.stream, { mimeType })
        : new MediaRecorder(destination.stream);

      recordingChunksRef.current = [];
      recordingStartedAtRef.current = Date.now();
      const currentRideId = activeRideIdRef.current;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordingChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const ext = finalType.includes('ogg') ? 'ogg' : finalType.includes('mp4') ? 'm4a' : 'webm';
        const blob = new Blob(recordingChunksRef.current, { type: finalType });
        recordingChunksRef.current = [];

        if (audioCtxRef.current) {
          audioCtxRef.current.close().catch(() => {});
          audioCtxRef.current = null;
        }
        mediaRecorderRef.current = null;

        if (currentRideId) {
          socketRef.current?.emit('call:recording-state', { rideId: currentRideId, recording: false });
        }

        if (blob.size > 0) {
          if (lastRecordingUrlRef.current) {
            URL.revokeObjectURL(lastRecordingUrlRef.current);
          }
          const url = URL.createObjectURL(blob);
          lastRecordingUrlRef.current = url;
          const durationSec = Math.max(1, Math.round((Date.now() - recordingStartedAtRef.current) / 1000));
          setLastCallRecording({
            url,
            filename: `rideflow-call-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`,
            durationSec,
            sizeKb: Math.max(1, Math.round(blob.size / 1024)),
          });
          toast('Call recording saved', 'transit');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setIsRecordingCall(true);
      setRecordingElapsed(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingElapsed((prev) => prev + 1);
      }, 1000);

      if (currentRideId) {
        socketRef.current?.emit('call:recording-state', { rideId: currentRideId, recording: true });
      }
      toast('Recording started — Sarathi notified', 'neutral');
    } catch (err) {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      toast(err.message || 'Could not start call recording', 'danger');
    }
  }, [isRecordingCall, stopCallRecording, toast]);

  const cleanupMedia = useCallback(() => {
    stopCallRecording();
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    pendingOfferRef.current = null;
    pendingIceRef.current = [];
  }, [stopCallRecording]);

  const createPeerConnection = useCallback(async (rideId) => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      const origin = window.location.origin;
      const err = new Error(
        `Android/mobile Chrome blocks Microphone & WebRTC on plain HTTP (${origin}). Enable HTTPS or whitelist this URL in chrome://flags/#unsafely-treat-insecure-origin-as-secure.`
      );
      err.code = 'INSECURE_CONTEXT';
      throw err;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      throw new Error('This browser does not support WebRTC audio calling.');
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (mediaErr) {
      if (mediaErr.name === 'NotAllowedError' || mediaErr.name === 'PermissionDeniedError') {
        throw new Error('Microphone permission denied. Allow microphone access in browser settings.');
      }
      if (mediaErr.name === 'NotFoundError') {
        throw new Error('No microphone detected on this device.');
      }
      throw new Error(mediaErr.message || 'Could not access microphone.');
    }
    localStreamRef.current = stream;

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('call:ice-candidate', { rideId, candidate: event.candidate });
      }
    };

    pc.ontrack = (event) => {
      if (event.streams?.[0]) {
        remoteStreamRef.current = event.streams[0];
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = event.streams[0];
          remoteAudioRef.current.play?.().catch(() => {});
        }
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setCallState((prev) => (prev ? { ...prev, status: 'connected' } : prev));
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        cleanupMedia();
        setCallState(null);
      }
    };

    return pc;
  }, [cleanupMedia]);

  const startCall = useCallback(async () => {
    if (!activeRide?._id || !socketRef.current?.connected) {
      toast('Connect to live ride before calling', 'danger');
      return;
    }
    const rideId = activeRide._id;
    const peerName = activeRide.captain?.name || 'Sarathi';
    setCallState({ rideId, peerName, status: 'calling', muted: false, error: null });
    try {
      const pc = await createPeerConnection(rideId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current.emit('call:offer', { rideId, sdp: offer });
    } catch (err) {
      cleanupMedia();
      setCallState({
        rideId,
        peerName,
        status: 'error',
        muted: false,
        error: err.message || 'Microphone access denied',
        errorCode: err.code || null,
      });
    }
  }, [activeRide, createPeerConnection, cleanupMedia, toast]);

  const answerCall = useCallback(async () => {
    const incoming = pendingOfferRef.current;
    if (!incoming?.rideId || !incoming?.sdp) return;
    try {
      const pc = await createPeerConnection(incoming.rideId);
      await pc.setRemoteDescription(new RTCSessionDescription(incoming.sdp));
      for (const cand of pendingIceRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      pendingIceRef.current = [];
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socketRef.current?.emit('call:answer', { rideId: incoming.rideId, sdp: answer });
      setCallState((prev) => (prev ? { ...prev, status: 'connected' } : prev));
    } catch (err) {
      cleanupMedia();
      setCallState((prev) =>
        prev
          ? {
              ...prev,
              status: 'error',
              error: err.message || 'Could not answer call',
              errorCode: err.code || null,
            }
          : null
      );
    }
  }, [createPeerConnection, cleanupMedia]);

  const rejectCall = useCallback(() => {
    if (callState?.rideId) {
      socketRef.current?.emit('call:reject', { rideId: callState.rideId, reason: 'Declined' });
    }
    cleanupMedia();
    setCallState(null);
  }, [callState?.rideId, cleanupMedia]);

  const hangupCall = useCallback(() => {
    if (callState?.rideId && callState.status !== 'error') {
      socketRef.current?.emit('call:hangup', { rideId: callState.rideId });
    }
    cleanupMedia();
    setCallState(null);
  }, [callState?.rideId, callState?.status, cleanupMedia]);

  const toggleCallMute = useCallback(() => {
    const tracks = localStreamRef.current?.getAudioTracks?.() || [];
    if (!tracks.length) return;
    const nextMuted = tracks[0].enabled;
    tracks.forEach((tr) => {
      tr.enabled = !nextMuted;
    });
    setCallState((prev) => (prev ? { ...prev, muted: nextMuted } : prev));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('rideflow_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const applyServerUser = useCallback((u) => {
    if (!u) return;
    setRider({
      id: u._id,
      name: `${u.fullname?.firstname || ''} ${u.fullname?.lastname || ''}`.trim() || u.email,
      email: u.email,
      phone: u.phone || '',
      rating: u.rating || 0,
      memberSince: u.createdAt ? new Date(u.createdAt).getFullYear().toString() : '',
    });
    if (typeof u.walletBalance === 'number') setWalletBalance(u.walletBalance);
    if (typeof u.payLaterUsed === 'number') setPayLaterUsed(u.payLaterUsed);
    if (typeof u.payLaterLimit === 'number') setPayLaterLimit(u.payLaterLimit);
    if (typeof u.passActive === 'boolean') setPassActive(u.passActive);
    if (Array.isArray(u.savedPlaces)) setSavedPlaces(u.savedPlaces);
    if (Array.isArray(u.trustedContacts)) setTrustedContacts(u.trustedContacts);
    if (Array.isArray(u.transactions)) setTransactions(u.transactions);
    if (u.preferences) setPreferences((prev) => ({ ...prev, ...u.preferences }));
  }, []);

  // Load health & real active captains publicly (no hardcoded passwords or fake auth!)
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const health = await checkBackendHealth();
      if (cancelled) return;
      setBackendConnected(health.ok);
      setDbMode(health.db?.mode || null);

      if (health.ok) {
        try {
          const capRes = await riderApi.getNearbyCaptains();
          if (!cancelled && Array.isArray(capRes.data.captains)) {
            setNearbyCaptains(capRes.data.captains);
          }
        } catch {
          // ignore
        }

        const token = getStoredRiderToken();
        if (token) {
          try {
            const prof = await riderApi.getProfile();
            if (!cancelled) applyServerUser(prof.data.user);
            const [histRes, actRes] = await Promise.all([
              riderApi.getHistory(),
              riderApi.getActiveRide(),
            ]);
            if (!cancelled && Array.isArray(histRes.data.rides)) {
              setTripHistory(histRes.data.rides.map(mapServerRideToUi));
            }
            if (!cancelled && actRes.data.ride) {
              const mapped = mapServerRideToUi(actRes.data.ride);
              setActiveRide(mapped);
              setPickup(mapped.pickup);
              if (mapped.category === 'daily') setDestination(mapped.destination);
              setRideCategory(mapped.category || 'daily');
              setSelectedVehicleId(mapped.vehicleId || 'go');
              setChatMessages(mapped.chatMessages || []);
              if (mapped.captainLocation) {
                setLiveCaptainLocation({
                  location: { ltd: mapped.captainLocation.ltd, lng: mapped.captainLocation.lng },
                  heading: mapped.captainLocation.heading || 0,
                  accuracyM: mapped.captainLocation.accuracyM ?? null,
                  distanceKm: null,
                  distanceM: null,
                  etaMin: null,
                  progress: mapped.progress,
                  updatedAt: Date.now(),
                });
              }
              setBookingStage(mapped.status === 'pending' ? 'matching' : 'riding');
            }
          } catch {
            setStoredRiderToken(null);
            if (!cancelled) setRider(null);
          }
        }
      }
      if (!cancelled) setAuthReady(true);
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [applyServerUser]);

  // Real-time Socket.IO connection whenever a real rider is authenticated
  useEffect(() => {
    if (!backendConnected || !rider?.id) return undefined;

    const token = getStoredRiderToken();
    if (!token) return undefined;

    const s = io(API_BASE_URL, {
      auth: { token },
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });
    socketRef.current = s;

    s.on('connect', () => {
      s.emit('join');
    });

    s.on('connect_error', (err) => {
      console.warn('Rider socket auth/connect warning:', err.message);
    });

    s.on('call:incoming', ({ rideId, sdp, fromName }) => {
      pendingOfferRef.current = { rideId, sdp };
      pendingIceRef.current = [];
      setCallState({ rideId, peerName: fromName || 'Sarathi', status: 'incoming', muted: false, error: null });
    });

    s.on('call:answered', async ({ sdp }) => {
      try {
        if (pcRef.current && sdp) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
          for (const cand of pendingIceRef.current) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          pendingIceRef.current = [];
          setCallState((prev) => (prev ? { ...prev, status: 'connected' } : prev));
        }
      } catch (err) {
        toast(`Call setup error: ${err.message}`, 'danger');
      }
    });

    s.on('call:ice-candidate', async ({ candidate }) => {
      if (!candidate) return;
      if (pcRef.current?.remoteDescription) {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      } else {
        pendingIceRef.current.push(candidate);
      }
    });

    s.on('call:rejected', ({ reason }) => {
      cleanupMedia();
      setCallState(null);
      toast(`Call declined: ${reason || 'Unavailable'}`, 'neutral');
    });

    s.on('call:ended', () => {
      cleanupMedia();
      setCallState(null);
      toast('Call ended', 'neutral');
    });

    s.on('call:recording-state', ({ recording }) => {
      setCallState((prev) => (prev ? { ...prev, peerRecording: Boolean(recording) } : prev));
      if (recording) toast('Sarathi started recording this call', 'neutral');
    });

    s.on('call:error', ({ message }) => {
      cleanupMedia();
      setCallState((prev) => (prev ? { ...prev, status: 'error', error: message || 'Peer offline' } : null));
    });

    s.on('ride-confirmed', (rideDoc) => {
      const mapped = mapServerRideToUi(rideDoc);
      lastLocationPacketAtRef.current = 0;
      setActiveRide(mapped);
      setLiveCaptainLocation(
        mapped.captainLocation
          ? {
              location: { ltd: mapped.captainLocation.ltd, lng: mapped.captainLocation.lng },
              heading: mapped.captainLocation.heading || 0,
              accuracyM: mapped.captainLocation.accuracyM ?? null,
              distanceKm: null,
              distanceM: null,
              etaMin: null,
              progress: mapped.progress,
              updatedAt: Date.now(),
            }
          : null
      );
      setChatMessages(mapped.chatMessages || []);
      setBookingStage('riding');
      toast(`${mapped.captain?.name || 'A Sarathi'} accepted your ride`, 'transit');
    });

    s.on('ride-arrived', () => {
      setActiveRide((prev) => (prev ? { ...prev, status: 'arrived', progress: 1, etaToPickupMin: 0 } : prev));
      toast('Sarathi arrived at pickup point', 'transit');
    });

    s.on('ride-started', () => {
      setActiveRide((prev) => (prev ? { ...prev, status: 'ongoing', progress: 0 } : prev));
      toast('PIN verified · Trip started', 'transit');
    });

    s.on('ride-ended', (rideDoc) => {
      const mapped = mapServerRideToUi(rideDoc);
      setActiveRide((prev) => (prev ? { ...prev, ...mapped, status: 'completed', progress: 1 } : mapped));
      // Refresh user wallet/PayLater balance from MongoDB
      riderApi.getProfile().then((res) => applyServerUser(res.data.user)).catch(() => {});
      toast('You have arrived at your destination', 'transit');
    });

    s.on('ride-cancelled', ({ reason, cancelledBy } = {}) => {
      lastLocationPacketAtRef.current = 0;
      setActiveRide(null);
      setLiveCaptainLocation(null);
      setBookingStage('search');
      toast(
        cancelledBy === 'captain'
          ? `Sarathi cancelled: ${reason || 'Unavailable'}`
          : 'Ride was cancelled',
        'danger'
      );
    });

    s.on('ride-message', ({ msg }) => {
      if (msg) setChatMessages((prev) => [...prev, msg]);
    });

    s.on('captain-location-update', (payload) => {
      if (!payload?.location) return;
      lastLocationPacketAtRef.current = Date.now();
      setLiveCaptainLocation(payload);
      setActiveRide((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          etaToPickupMin:
            prev.status === 'arriving' && payload.etaMin != null
              ? payload.etaMin
              : prev.etaToPickupMin,
          progress: payload.progress != null ? payload.progress : prev.progress,
        };
      });
    });

    // Real-time fleet marker movement (even on idle map before booking!)
    s.on('captain-moved', (payload) => {
      if (!payload?.captainId || !payload?.location) return;
      setLastMovedCaptain(payload);
      setNearbyCaptains((prev) => {
        const idx = prev.findIndex((c) => String(c._id) === String(payload.captainId));
        if (idx === -1) {
          return [
            ...prev,
            {
              _id: payload.captainId,
              location: payload.location,
              heading: payload.heading || 0,
              vehicle: { vehicleType: payload.vehicleType || 'go' },
              status: 'active',
            },
          ];
        }
        const next = prev.slice();
        next[idx] = {
          ...next[idx],
          location: payload.location,
          heading: payload.heading || 0,
        };
        return next;
      });
    });

    // Remove captain marker cleanly on disconnect (same lifecycle as Leaflet/Socket.IO tracker)
    s.on('captain-disconnected', ({ captainId }) => {
      if (!captainId) return;
      setNearbyCaptains((prev) => prev.filter((c) => String(c._id) !== String(captainId)));
      if (String(activeRideCaptainIdRef.current) === String(captainId)) {
        setLiveCaptainLocation((prev) => (prev ? { ...prev, offline: true } : { offline: true }));
      }
    });

    // Keep nearby active captains synced from MongoDB while preserving live headings
    const capPoll = setInterval(() => {
      riderApi
        .getNearbyCaptains()
        .then((res) => {
          const fresh = res.data.captains || [];
          setNearbyCaptains((prev) => {
            const headingMap = new Map(prev.map((c) => [String(c._id), c.heading || 0]));
            return fresh.map((c) => ({ ...c, heading: c.heading || headingMap.get(String(c._id)) || 0 }));
          });
        })
        .catch(() => {});
    }, 10000);

    // Fallback sync for active ride location if Socket.IO packets pause > 5s (mobile network blip)
    const activePoll = setInterval(() => {
      if (!activeRideIdRef.current) return;
      if (Date.now() - lastLocationPacketAtRef.current < 5000) return;
      riderApi
        .getActiveRide()
        .then((res) => {
          const doc = res.data?.ride;
          if (!doc) return;
          const mapped = mapServerRideToUi(doc);
          if (mapped) {
            setActiveRide((prev) =>
              prev && prev._id === mapped._id && prev.status !== mapped.status
                ? { ...prev, status: mapped.status, progress: mapped.progress }
                : prev
            );
          }
          if (mapped?.captainLocation) {
            setLiveCaptainLocation((prev) => {
              const unchanged =
                prev?.location?.ltd === mapped.captainLocation.ltd &&
                prev?.location?.lng === mapped.captainLocation.lng &&
                !prev?.offline;
              if (unchanged) return prev;
              return {
                rideId: mapped._id,
                captainId: mapped.captain?.id,
                location: mapped.captainLocation,
                heading: prev?.heading || 0,
                distanceKm: prev?.distanceKm ?? null,
                distanceM: prev?.distanceM ?? null,
                etaMin: prev?.etaMin ?? null,
                progress: mapped.progress,
                updatedAt: Date.now(),
              };
            });
          }
        })
        .catch(() => {});
    }, 5000);

    return () => {
      clearInterval(capPoll);
      clearInterval(activePoll);
      cleanupMedia();
      s.disconnect();
      socketRef.current = null;
    };
  }, [backendConnected, rider?.id, applyServerUser, cleanupMedia, toast]);

  const effectiveDestination = useMemo(() => {
    if (rideCategory === 'rental') {
      const pkg = RENTAL_PACKAGES.find((p) => p.id === rentalPackageId) || RENTAL_PACKAGES[1];
      return pickup
        ? {
            id: `rental-${pkg.id}`,
            name: `Rental · ${pkg.label} / ${pkg.km} km`,
            address: `Flexible stops starting from ${pickup.name}`,
            coords: pickup.coords,
          }
        : null;
    }
    if (rideCategory === 'outstation') return outstationDest;
    return destination;
  }, [rideCategory, rentalPackageId, outstationDest, destination, pickup]);

  const routeInfo = useMemo(() => {
    if (rideCategory === 'rental') {
      const pkg = RENTAL_PACKAGES.find((p) => p.id === rentalPackageId) || RENTAL_PACKAGES[1];
      return { distanceKm: pkg.km, waypoints: pickup?.coords ? [pickup.coords] : [] };
    }
    if (rideCategory === 'outstation') {
      const dist = outstationDest
        ? outstationTripType === 'roundtrip'
          ? outstationDest.distanceKm * 2
          : outstationDest.distanceKm
        : 0;
      const waypoints =
        pickup?.coords && outstationDest?.coords ? [pickup.coords, outstationDest.coords] : [];
      return { distanceKm: dist, waypoints };
    }
    return computeRouteMetrics(pickup, destination, stops);
  }, [rideCategory, rentalPackageId, outstationDest, outstationTripType, pickup, destination, stops]);

  const fallbackRoutePath = useMemo(
    () => (routeInfo.waypoints.length >= 2 ? buildSmoothRoute(routeInfo.waypoints) : []),
    [routeInfo.waypoints]
  );

  // Fetch real road-hugging driving geometry via /maps/route (Google Directions or free OSRM)
  useEffect(() => {
    if (
      !backendConnected ||
      !getStoredRiderToken() ||
      rideCategory === 'rental' ||
      routeInfo.waypoints.length < 2
    ) {
      return undefined;
    }
    const start = routeInfo.waypoints[0];
    const end = routeInfo.waypoints[routeInfo.waypoints.length - 1];
    const key = `${start[0].toFixed(4)},${start[1].toFixed(4)}->${end[0].toFixed(4)},${end[1].toFixed(4)}`;
    let cancelled = false;
    riderApi
      .getRoute(start, end)
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.path) && res.data.path.length >= 2) {
          setLiveRouteData({ key, path: res.data.path, provider: res.data.provider });
        }
      })
      .catch(() => {
        // Keep curved fallback route seamlessly
      });
    return () => {
      cancelled = true;
    };
  }, [backendConnected, rideCategory, routeInfo.waypoints]);

  const routePath = useMemo(() => {
    if (routeInfo.waypoints.length < 2) return [];
    const start = routeInfo.waypoints[0];
    const end = routeInfo.waypoints[routeInfo.waypoints.length - 1];
    const key = `${start[0].toFixed(4)},${start[1].toFixed(4)}->${end[0].toFixed(4)},${end[1].toFixed(4)}`;
    if (liveRouteData.key === key && liveRouteData.path?.length >= 2) {
      return liveRouteData.path;
    }
    return fallbackRoutePath;
  }, [routeInfo.waypoints, liveRouteData, fallbackRoutePath]);

  const fleetQuotes = useMemo(() => {
    if (rideCategory === 'rental') return calculateRentalQuotes(rentalPackageId);
    if (rideCategory === 'outstation') {
      return calculateOutstationQuotes(outstationDest, outstationTripType, outstationDays);
    }
    if (!destination) return calculateFleetQuotes(4.2, 0);
    return calculateFleetQuotes(routeInfo.distanceKm, stops.length);
  }, [rideCategory, rentalPackageId, outstationDest, outstationTripType, outstationDays, destination, routeInfo.distanceKm, stops.length]);

  const selectedQuote = useMemo(() => {
    const found = fleetQuotes.find((v) => v.id === selectedVehicleId);
    return found || fleetQuotes.find((v) => v.id === 'go') || fleetQuotes[0];
  }, [fleetQuotes, selectedVehicleId]);

  useEffect(() => {
    if (fleetQuotes.length && !fleetQuotes.some((v) => v.id === selectedVehicleId)) {
      setSelectedVehicleId(fleetQuotes[0].id);
    }
  }, [fleetQuotes, selectedVehicleId]);

  const promoResult = useMemo(
    () => evaluatePromo(promoCode, selectedQuote?.id, selectedQuote?.fare || 0),
    [promoCode, selectedQuote?.id, selectedQuote?.fare]
  );

  const passDiscount = useMemo(() => {
    if (!passActive || rideCategory !== 'daily') return 0;
    if (selectedQuote?.id === 'moto' || selectedQuote?.id === 'auto') {
      return Math.round((selectedQuote?.fare || 0) * 0.1);
    }
    return 0;
  }, [passActive, rideCategory, selectedQuote?.id, selectedQuote?.fare]);

  const insuranceFee = preferences.rideInsurance ? 1 : 0;
  const finalFare = useMemo(() => {
    const base = selectedQuote?.fare || 0;
    return Math.max(20, base + insuranceFee - promoResult.discount - passDiscount);
  }, [selectedQuote?.fare, insuranceFee, promoResult.discount, passDiscount]);

  const confirmSelectionAndProceed = useCallback(async () => {
    if (!backendConnected || !getStoredRiderToken()) {
      toast('Please sign in with the live server to book a ride', 'danger');
      return;
    }
    if (!pickup || !effectiveDestination) {
      toast('Select pickup and destination first', 'danger');
      return;
    }
    try {
      const res = await riderApi.createRide({
        pickup: pickup.name,
        pickupPlace: pickup,
        destination: effectiveDestination.name,
        destinationPlace: effectiveDestination,
        category: rideCategory,
        rentalPackageId: rideCategory === 'rental' ? rentalPackageId : null,
        outstationTripType: rideCategory === 'outstation' ? outstationTripType : null,
        outstationDays,
        vehicleType: selectedQuote.id,
        stops: rideCategory === 'daily' ? stops.filter(Boolean) : [],
        distanceKm: routeInfo.distanceKm,
        promoCode,
        insuranceFee,
        paymentMethod: selectedPaymentId,
        note: rideNote,
        forOther: rideForOther.enabled ? rideForOther : null,
        scheduledAt: scheduledAt || null,
      });
      const mapped = mapServerRideToUi(res.data);

      if (scheduledAt) {
        const hist = await riderApi.getHistory();
        setTripHistory((hist.data.rides || []).map(mapServerRideToUi));
        toast(`Ride scheduled for ${scheduledAt}`, 'transit');
        setScheduledAt(null);
        setBookingStage('search');
        if (rideCategory === 'daily') {
          setDestination(null);
          setStops([]);
        }
        return;
      }

      setActiveRide(mapped);
      setChatMessages([]);
      setBookingStage('matching');
      toast(`Ride #${mapped.id} sent to online Sarathis`, 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Could not book ride', 'danger');
    }
  }, [
    backendConnected,
    pickup,
    effectiveDestination,
    rideCategory,
    rentalPackageId,
    outstationTripType,
    outstationDays,
    selectedQuote,
    stops,
    routeInfo.distanceKm,
    promoCode,
    insuranceFee,
    selectedPaymentId,
    rideNote,
    rideForOther,
    scheduledAt,
    toast,
  ]);

  const completeAndRateRide = useCallback(
    async ({ rating, tip = 0, tags = [] }) => {
      if (!activeRide?._id) return;
      try {
        await riderApi.rateRide({ rideId: activeRide._id, rating, tip, tags });
        const [histRes, profRes] = await Promise.all([
          riderApi.getHistory(),
          riderApi.getProfile(),
        ]);
        setTripHistory((histRes.data.rides || []).map(mapServerRideToUi));
        applyServerUser(profRes.data.user);
        setActiveRide(null);
        setLiveCaptainLocation(null);
        setChatMessages([]);
        setBookingStage('search');
        if (rideCategory === 'daily') {
          setDestination(null);
          setStops([]);
        }
        setPromoCode('');
        toast('Thanks for riding with RideFlow', 'transit');
      } catch (err) {
        toast(err.response?.data?.message || 'Could not submit rating', 'danger');
      }
    },
    [activeRide, rideCategory, applyServerUser, toast]
  );

  const cancelActiveOrSearch = useCallback(
    async (reason = 'Cancelled by Yatri') => {
      if (activeRide?._id) {
        try {
          await riderApi.cancelRide(activeRide._id, reason);
          const histRes = await riderApi.getHistory();
          setTripHistory((histRes.data.rides || []).map(mapServerRideToUi));
        } catch (err) {
          toast(err.response?.data?.message || 'Could not cancel ride', 'danger');
          return;
        }
      }
      setActiveRide(null);
      setLiveCaptainLocation(null);
      setChatMessages([]);
      setBookingStage('search');
      toast('Ride cancelled', 'neutral');
    },
    [activeRide, toast]
  );

  const sendChatMessage = useCallback(
    async (text) => {
      const clean = text.trim();
      if (!clean || !activeRide?._id) return;
      try {
        const res = await riderApi.sendMessage(activeRide._id, clean);
        setChatMessages((prev) => [...prev, res.data.msg]);
      } catch (err) {
        toast(err.response?.data?.message || 'Message failed to send', 'danger');
      }
    },
    [activeRide?._id, toast]
  );

  const triggerSosAlert = useCallback(
    async (note) => {
      if (!activeRide?._id) return false;
      try {
        await riderApi.triggerSos(activeRide._id, note);
        toast('Emergency SOS recorded in database', 'danger');
        return true;
      } catch (err) {
        toast(err.response?.data?.message || 'Failed to record SOS', 'danger');
        return false;
      }
    },
    [activeRide?._id, toast]
  );

  const submitSupportTicket = useCallback(
    async (rideId, message) => {
      try {
        const res = await riderApi.createSupportTicket(rideId, message);
        toast(`Support ticket ${res.data.ticket.id} created`, 'transit');
        return res.data.ticket;
      } catch (err) {
        toast(err.response?.data?.message || 'Could not create ticket', 'danger');
        return null;
      }
    },
    [toast]
  );

  const topUpWallet = useCallback(
    async (amount) => {
      try {
        const res = await riderApi.topUpWallet(Number(amount));
        applyServerUser(res.data.user);
        toast(`₹${amount} added to RideFlow Wallet`, 'transit');
      } catch (err) {
        toast(err.response?.data?.message || 'Top-up failed', 'danger');
      }
    },
    [applyServerUser, toast]
  );

  const settlePayLaterBill = useCallback(async () => {
    try {
      const res = await riderApi.settlePayLater();
      applyServerUser(res.data.user);
      toast('PayLater bill cleared', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Settlement failed', 'danger');
    }
  }, [applyServerUser, toast]);

  const updateRiderProfile = useCallback(
    async ({ firstname, lastname, email, phone }) => {
      try {
        const res = await riderApi.updateProfile({
          fullname: { firstname: firstname.trim(), lastname: (lastname || '').trim() },
          email: email.trim().toLowerCase(),
          phone: (phone || '').trim(),
        });
        applyServerUser(res.data.user);
        toast('Profile saved to database', 'transit');
        return true;
      } catch (err) {
        toast(err.response?.data?.message || 'Could not update profile', 'danger');
        return false;
      }
    },
    [applyServerUser, toast]
  );

  const togglePass = useCallback(
    async (next) => {
      try {
        const res = await riderApi.togglePass(typeof next === 'boolean' ? next : !passActive);
        applyServerUser(res.data.user);
        toast(res.data.user.passActive ? 'RideFlow Pass activated' : 'RideFlow Pass paused', 'transit');
      } catch (err) {
        toast(err.response?.data?.message || 'Could not update pass', 'danger');
      }
    },
    [passActive, applyServerUser, toast]
  );

  const updatePreferences = useCallback(
    async (updater) => {
      const next = typeof updater === 'function' ? updater(preferences) : updater;
      setPreferences(next);
      if (getStoredRiderToken()) {
        try {
          const res = await riderApi.updatePreferences(next);
          applyServerUser(res.data.user);
        } catch (err) {
          toast(err.response?.data?.message || 'Could not save preferences', 'danger');
        }
      }
    },
    [preferences, applyServerUser, toast]
  );

  const savePlace = useCallback(
    async (place) => {
      const exists = savedPlaces.find((p) => p.id === place.id);
      const next = exists ? savedPlaces.map((p) => (p.id === place.id ? place : p)) : [...savedPlaces, place];
      try {
        const res = await riderApi.updateSavedPlaces(next);
        applyServerUser(res.data.user);
        toast(`${place.label} saved`, 'transit');
      } catch (err) {
        toast(err.response?.data?.message || 'Could not save place', 'danger');
      }
    },
    [savedPlaces, applyServerUser, toast]
  );

  const deleteSavedPlace = useCallback(
    async (id) => {
      const next = savedPlaces.filter((p) => p.id !== id);
      try {
        const res = await riderApi.updateSavedPlaces(next);
        applyServerUser(res.data.user);
        toast('Saved place removed', 'neutral');
      } catch (err) {
        toast(err.response?.data?.message || 'Could not remove place', 'danger');
      }
    },
    [savedPlaces, applyServerUser, toast]
  );

  const addTrustedContact = useCallback(
    async (contact) => {
      const next = [...trustedContacts, { ...contact, id: `tc-${Date.now()}` }];
      try {
        const res = await riderApi.updateTrustedContacts(next);
        applyServerUser(res.data.user);
        toast('Trusted contact added', 'transit');
      } catch (err) {
        toast(err.response?.data?.message || 'Could not add contact', 'danger');
      }
    },
    [trustedContacts, applyServerUser, toast]
  );

  const removeTrustedContact = useCallback(
    async (id) => {
      const next = trustedContacts.filter((c) => c.id !== id);
      try {
        const res = await riderApi.updateTrustedContacts(next);
        applyServerUser(res.data.user);
      } catch (err) {
        toast(err.response?.data?.message || 'Could not remove contact', 'danger');
      }
    },
    [trustedContacts, applyServerUser, toast]
  );

  const hydrateAfterAuth = useCallback(
    async (userDoc) => {
      applyServerUser(userDoc);
      try {
        const [histRes, actRes, capRes] = await Promise.all([
          riderApi.getHistory(),
          riderApi.getActiveRide(),
          riderApi.getNearbyCaptains(),
        ]);
        setTripHistory((histRes.data.rides || []).map(mapServerRideToUi));
        setNearbyCaptains(capRes.data.captains || []);
        if (actRes.data.ride) {
          const mapped = mapServerRideToUi(actRes.data.ride);
          lastLocationPacketAtRef.current = 0;
          setActiveRide(mapped);
          setLiveCaptainLocation(
            mapped.captainLocation
              ? {
                  location: { ltd: mapped.captainLocation.ltd, lng: mapped.captainLocation.lng },
                  heading: mapped.captainLocation.heading || 0,
                  accuracyM: mapped.captainLocation.accuracyM ?? null,
                  distanceKm: null,
                  distanceM: null,
                  etaMin: null,
                  progress: mapped.progress,
                  updatedAt: Date.now(),
                }
              : null
          );
          setPickup(mapped.pickup);
          if (mapped.category === 'daily') setDestination(mapped.destination);
          setRideCategory(mapped.category || 'daily');
          setSelectedVehicleId(mapped.vehicleId || 'go');
          setChatMessages(mapped.chatMessages || []);
          setBookingStage(mapped.status === 'pending' ? 'matching' : 'riding');
        }
      } catch {
        // ignore
      }
    },
    [applyServerUser]
  );

  const logoutRider = useCallback(async () => {
    try {
      await riderApi.logout();
    } catch {
      // ignore
    }
    setStoredRiderToken(null);
    setRider(null);
    setActiveRide(null);
    setTripHistory([]);
    setSavedPlaces([]);
    setTrustedContacts([]);
    setTransactions([]);
    setWalletBalance(0);
    setPayLaterUsed(0);
    setLiveCaptainLocation(null);
    setBookingStage('search');
  }, []);

  const swapEndpoints = useCallback(() => {
    if (!destination) return;
    const prevP = pickup;
    setPickup(destination);
    setDestination(prevP);
  }, [pickup, destination]);

  const rebookTrip = useCallback((trip) => {
    setRideCategory(trip.category || 'daily');
    setPickup(trip.pickup);
    if ((trip.category || 'daily') === 'daily') {
      setDestination(trip.destination);
      setStops(trip.stops || []);
    }
    setSelectedVehicleId(trip.vehicleId || 'go');
    setBookingStage('select');
  }, []);

  const value = {
    theme,
    toggleTheme,
    backendConnected,
    dbMode,
    authReady,
    applyServerUser,
    hydrateAfterAuth,
    logoutRider,
    rider,
    setRider,
    updateRiderProfile,
    savedPlaces,
    savePlace,
    deleteSavedPlace,
    tripHistory,
    walletBalance,
    payLaterUsed,
    payLaterLimit,
    settlePayLaterBill,
    transactions,
    topUpWallet,
    paymentMethods: PAYMENT_METHODS,
    trustedContacts,
    addTrustedContact,
    removeTrustedContact,
    passActive,
    setPassActive: togglePass,
    preferences,
    setPreferences: updatePreferences,
    rideCategory,
    setRideCategory,
    rentalPackageId,
    setRentalPackageId,
    outstationDest,
    setOutstationDest,
    outstationTripType,
    setOutstationTripType,
    outstationDays,
    setOutstationDays,
    pickup,
    setPickup,
    destination,
    setDestination,
    effectiveDestination,
    stops,
    setStops,
    bookingStage,
    setBookingStage,
    selectedVehicleId,
    setSelectedVehicleId,
    promoCode,
    setPromoCode,
    promoResult,
    passDiscount,
    insuranceFee,
    finalFare,
    rideNote,
    setRideNote,
    rideForOther,
    setRideForOther,
    scheduledAt,
    setScheduledAt,
    selectedPaymentId,
    setSelectedPaymentId,
    pinMode,
    setPinMode,
    routeInfo,
    routePath,
    fleetQuotes,
    selectedQuote,
    nearbyCaptains,
    liveCaptainLocation,
    lastMovedCaptain,
    activeRide,
    chatMessages,
    sendChatMessage,
    callState,
    startCall,
    answerCall,
    rejectCall,
    hangupCall,
    toggleCallMute,
    isRecordingCall,
    recordingElapsed,
    lastCallRecording,
    startCallRecording,
    stopCallRecording,
    clearCallRecording,
    remoteAudioRef,
    routeProvider: liveRouteData.provider,
    triggerSosAlert,
    submitSupportTicket,
    confirmSelectionAndProceed,
    completeAndRateRide,
    cancelActiveOrSearch,
    swapEndpoints,
    rebookTrip,
    toasts,
    toast,
    dismissToast,
  };

  return <RiderStoreContext.Provider value={value}>{children}</RiderStoreContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRiderStore() {
  const ctx = useContext(RiderStoreContext);
  if (!ctx) throw new Error('useRiderStore must be used inside RiderStoreProvider');
  return ctx;
}
