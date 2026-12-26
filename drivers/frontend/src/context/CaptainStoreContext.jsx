import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import {
  API_BASE_URL,
  captainApi,
  getCaptainToken,
  setCaptainToken,
} from '../services/api';

const CaptainStoreContext = createContext(null);

function canonicalVehicle(type) {
  const t = String(type || '').toLowerCase().trim();
  if (t === 'motorcycle' || t === 'moto') return 'moto';
  if (t === 'car' || t === 'go') return 'go';
  return t;
}

export function CaptainStoreProvider({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('rf_cap_theme') || 'light');
  const [captain, setCaptain] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [dbConnected, setDbConnected] = useState(false);

  const [pendingRides, setPendingRides] = useState([]);
  const [activeRide, setActiveRide] = useState(null);
  const [earningsData, setEarningsData] = useState(null);
  const [tripHistory, setTripHistory] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [livePos, setLivePos] = useState(null);
  const [isStreamingGps, setIsStreamingGps] = useState(false);
  const [gpsState, setGpsState] = useState({ status: 'idle', accuracyM: null, lastSentAt: null, message: '' });
  const [toasts, setToasts] = useState([]);
  const [callState, setCallState] = useState(null);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [isRecordingCall, setIsRecordingCall] = useState(false);
  const [recordingElapsed, setRecordingElapsed] = useState(0);
  const [lastCallRecording, setLastCallRecording] = useState(null);

  const socketRef = useRef(null);
  const watchIdRef = useRef(null);
  const gpsIntervalRef = useRef(null);
  const gpsRetryTimerRef = useRef(null);
  const lastHttpGpsRef = useRef(0);
  const bestGpsFixRef = useRef({ accuracyM: Infinity, at: 0 });
  const captainStatusRef = useRef(null);
  const startWatchGpsRef = useRef(null);
  const activeRideIdRef = useRef(null);
  const pendingRideIdsRef = useRef(new Set());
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
    setToasts((prev) => {
      if (prev.some((t) => t.message === message)) return prev;
      return [...prev.slice(-2), { id, message, tone }];
    });
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3400);
  }, []);

  useEffect(() => {
    activeRideIdRef.current = activeRide?._id || null;
  }, [activeRide?._id]);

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
            filename: `rideflow-captain-call-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`,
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
      toast('Recording started — Yatri notified', 'neutral');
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
      return;
    }
    const rideId = activeRide._id;
    const peerName = `${activeRide.user?.fullname?.firstname || ''} ${activeRide.user?.fullname?.lastname || ''}`.trim() || 'Yatri';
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
  }, [activeRide, createPeerConnection, cleanupMedia]);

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
    captainStatusRef.current = captain?.status || null;
  }, [captain?.status]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('rf_cap_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => setTheme((t) => (t === 'light' ? 'dark' : 'light')), []);

  const stopGpsStream = useCallback(() => {
    if (watchIdRef.current != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (gpsIntervalRef.current) {
      clearInterval(gpsIntervalRef.current);
      gpsIntervalRef.current = null;
    }
    if (gpsRetryTimerRef.current) {
      clearTimeout(gpsRetryTimerRef.current);
      gpsRetryTimerRef.current = null;
    }
    setIsStreamingGps(false);
    setGpsState((prev) =>
      prev.status === 'blocked-http' || prev.status === 'denied'
        ? prev
        : { status: 'idle', accuracyM: null, lastSentAt: null, message: '' }
    );
  }, []);

  const refreshData = useCallback(async () => {
    if (!getCaptainToken()) return;
    try {
      const [pendRes, actRes, earnRes, histRes] = await Promise.all([
        captainApi.getPendingRides(),
        captainApi.getActiveRide(),
        captainApi.getEarnings(),
        captainApi.getHistory(),
      ]);
      setPendingRides(pendRes.data.rides || []);
      if (actRes.data.ride) {
        setActiveRide(actRes.data.ride);
        setChatMessages(actRes.data.ride.chatMessages || []);
      } else {
        setActiveRide(null);
      }
      setEarningsData(earnRes.data);
      setTripHistory(histRes.data.rides || []);
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const h = await captainApi.health();
        if (!cancelled) setDbConnected(h.data?.status === 'ok');
      } catch {
        if (!cancelled) setDbConnected(false);
      }

      const token = getCaptainToken();
      if (token) {
        try {
          const prof = await captainApi.getProfile();
          if (!cancelled) {
            const c = prof.data.captain;
            setCaptain(c);
            if (c.location?.ltd != null && c.location?.lng != null) {
              setLivePos({ ltd: c.location.ltd, lng: c.location.lng });
            }
          }
        } catch {
          setCaptainToken(null);
        }
      }
      if (!cancelled) setAuthReady(true);
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!captain?._id) return undefined;
    refreshData();

    const token = getCaptainToken();
    if (!token) return undefined;

    const s = io(API_BASE_URL, {
      auth: { token },
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });
    socketRef.current = s;

    s.on('connect', () => {
      s.emit('join');
      lastHttpGpsRef.current = 0;
      if (captainStatusRef.current === 'active') {
        startWatchGpsRef.current?.(false);
      }
    });

    s.on('connect_error', (err) => {
      console.warn('Captain socket auth/connect warning:', err.message);
    });

    s.on('call:incoming', ({ rideId, sdp, fromName }) => {
      pendingOfferRef.current = { rideId, sdp };
      pendingIceRef.current = [];
      setCallState({ rideId, peerName: fromName || 'Yatri', status: 'incoming', muted: false, error: null });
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
      if (recording) toast('Yatri started recording this call', 'neutral');
    });

    s.on('call:error', ({ message }) => {
      cleanupMedia();
      setCallState((prev) => (prev ? { ...prev, status: 'error', error: message || 'Peer offline' } : null));
    });

    s.on('new-ride', (ride) => {
      if (canonicalVehicle(ride?.vehicleType) !== canonicalVehicle(captain.vehicle?.vehicleType)) {
        return;
      }
      if (!ride?._id) return;
      const isNew = !pendingRideIdsRef.current.has(ride._id);
      pendingRideIdsRef.current.add(ride._id);
      setPendingRides((prev) => (prev.some((r) => r._id === ride._id) ? prev : [ride, ...prev]));
      if (isNew) {
        toast(`New ${ride.vehicleType?.toUpperCase()} ride · ₹${ride.fare} (${ride.pickup})`, 'transit');
      }
    });

    s.on('ride-taken', ({ rideId }) => {
      setPendingRides((prev) => prev.filter((r) => String(r._id) !== String(rideId)));
    });

    s.on('ride-cancelled', ({ reason }) => {
      setActiveRide(null);
      setChatMessages([]);
      toast(`Yatri cancelled: ${reason || 'Cancelled'}`, 'danger');
      refreshData();
    });

    s.on('ride-message', ({ msg }) => {
      if (msg) setChatMessages((prev) => [...prev, msg]);
    });

    const pollId = setInterval(() => {
      captainApi
        .getPendingRides()
        .then((res) => setPendingRides(res.data.rides || []))
        .catch(() => {});
    }, 6000);

    return () => {
      clearInterval(pollId);
      cleanupMedia();
      stopGpsStream();
      s.disconnect();
      socketRef.current = null;
    };
  }, [captain?._id, captain?.vehicle?.vehicleType, refreshData, cleanupMedia, stopGpsStream, toast]);

  const login = useCallback(
    async (email, password) => {
      const res = await captainApi.login({ email, password });
      setCaptainToken(res.data.token);
      setCaptain(res.data.captain);
      if (res.data.captain.location?.ltd != null && res.data.captain.location?.lng != null) {
        setLivePos({ ltd: res.data.captain.location.ltd, lng: res.data.captain.location.lng });
      }
      toast(`Welcome back, ${res.data.captain.fullname.firstname}`, 'transit');
      return res.data.captain;
    },
    [toast]
  );

  const register = useCallback(
    async (payload) => {
      const res = await captainApi.register(payload);
      setCaptainToken(res.data.token);
      setCaptain(res.data.captain);
      toast('Sarathi account registered', 'transit');
      return res.data.captain;
    },
    [toast]
  );

  const logout = useCallback(async () => {
    stopGpsStream();
    try {
      await captainApi.logout();
    } catch {
      // ignore
    }
    setCaptainToken(null);
    setCaptain(null);
    setActiveRide(null);
    setPendingRides([]);
    setLivePos(null);
    toast('Signed out cleanly', 'neutral');
  }, [stopGpsStream, toast]);

  const toggleOnlineStatus = useCallback(async () => {
    if (!captain) return;
    const next = captain.status === 'active' ? 'inactive' : 'active';
    try {
      const res = await captainApi.setStatus(next);
      setCaptain(res.data.captain);
      toast(next === 'active' ? 'You are ONLINE · Receiving rides' : 'You are OFFLINE', next === 'active' ? 'transit' : 'neutral');
    } catch (err) {
      toast(err.response?.data?.message || 'Could not update online status', 'danger');
    }
  }, [captain, toast]);

  const acceptRide = useCallback(
    async (rideId) => {
      try {
        const res = await captainApi.acceptRide(rideId);
        setActiveRide(res.data);
        setPendingRides((prev) => prev.filter((r) => r._id !== rideId));
        setChatMessages(res.data.chatMessages || []);
        startWatchGpsRef.current?.(false);
        toast('Ride accepted — drive to pickup!', 'transit');
      } catch (err) {
        toast(err.response?.data?.message || 'Could not accept ride', 'danger');
        refreshData();
      }
    },
    [toast, refreshData]
  );

  const skipRide = useCallback((rideId) => {
    setPendingRides((prev) => prev.filter((r) => r._id !== rideId));
  }, []);

  const markArrived = useCallback(async () => {
    if (!activeRide) return;
    try {
      const res = await captainApi.markArrived(activeRide._id);
      setActiveRide(res.data);
      toast('Yatri notified — ask for 4-digit PIN', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Could not mark arrived', 'danger');
      refreshData();
    }
  }, [activeRide, toast, refreshData]);

  const startRide = useCallback(
    async (otp) => {
      if (!activeRide) return false;
      try {
        const res = await captainApi.startRide(activeRide._id, otp);
        setActiveRide(res.data);
        startWatchGpsRef.current?.(false);
        toast('PIN verified · Trip started!', 'transit');
        return true;
      } catch (err) {
        toast(err.response?.data?.message || 'Invalid PIN', 'danger');
        return false;
      }
    },
    [activeRide, toast]
  );

  const endRide = useCallback(async () => {
    if (!activeRide) return;
    try {
      const res = await captainApi.endRide(activeRide._id);
      const earned = Math.round((res.data.fare || 0) * 0.85);
      setReviewTarget(res.data);
      setActiveRide(null);
      setChatMessages([]);
      toast(`Trip completed · Earned ₹${earned} net`, 'transit');
      refreshData();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not complete trip', 'danger');
      refreshData();
    }
  }, [activeRide, toast, refreshData]);

  const cancelActiveRide = useCallback(
    async ({ reason, review = '', reportedBehavior = false }) => {
      if (!activeRide) return false;
      try {
        stopGpsStream();
        await captainApi.cancelRide(activeRide._id, { reason, review, reportedBehavior });
        setActiveRide(null);
        setChatMessages([]);
        toast(
          reportedBehavior ? 'Ride cancelled & Yatri behavior flagged' : 'Ride cancelled',
          'danger'
        );
        refreshData();
        return true;
      } catch (err) {
        toast(err.response?.data?.message || 'Could not cancel ride', 'danger');
        return false;
      }
    },
    [activeRide, stopGpsStream, toast, refreshData]
  );

  const submitRiderReview = useCallback(
    async (rideId, rating, review, tags) => {
      try {
        await captainApi.rateRider({ rideId, rating, review, tags });
        toast('Yatri review saved', 'transit');
        refreshData();
        return true;
      } catch (err) {
        toast(err.response?.data?.message || 'Could not submit review', 'danger');
        return false;
      }
    },
    [toast, refreshData]
  );

  const sendMessage = useCallback(
    async (text) => {
      if (!activeRide || !text.trim()) return;
      try {
        const res = await captainApi.sendMessage(activeRide._id, text.trim());
        setChatMessages((prev) => [...prev, res.data.msg]);
      } catch (err) {
        toast(err.response?.data?.message || 'Message failed to send', 'danger');
      }
    },
    [activeRide, toast]
  );

  const requestPayout = useCallback(async () => {
    try {
      const res = await captainApi.requestPayout();
      setCaptain(res.data.captain);
      toast(`Payout ${res.data.payout.id} processed for ₹${res.data.payout.amount}`, 'transit');
      refreshData();
    } catch (err) {
      toast(err.response?.data?.message || 'Payout failed', 'danger');
    }
  }, [toast, refreshData]);

  const updateDocument = useCallback(
    async (key, number) => {
      try {
        const res = await captainApi.updateDocuments(key, number);
        setCaptain(res.data.captain);
        toast('Document saved & verified in MongoDB', 'transit');
        return true;
      } catch (err) {
        toast(err.response?.data?.message || 'Document update failed', 'danger');
        return false;
      }
    },
    [toast]
  );

  // Real device GPS streaming via watchPosition + active-ride high-accuracy pulse + HTTP fallback
  const publishPosition = useCallback(
    (position) => {
      if (!captain?._id) return;
      const { latitude, longitude, heading, accuracy } = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || (latitude === 0 && longitude === 0)) {
        return;
      }
      const accM = Number.isFinite(accuracy) ? Math.round(accuracy) : null;
      const now = Date.now();

      // Reject coarse cell-tower/Wi-Fi teleport fixes when we already have a fresh crisp GPS lock
      const best = bestGpsFixRef.current;
      const hasFreshFineFix = best.accuracyM <= 80 && now - best.at < 25000;
      if (hasFreshFineFix && accM != null && accM > 150) {
        return;
      }
      if (accM != null && (accM <= 80 || now - best.at >= 25000 || accM < best.accuracyM)) {
        bestGpsFixRef.current = { accuracyM: accM, at: now };
      }

      const hdgNum = Number.isFinite(heading) && heading > 0 ? Math.round(heading) : null;
      setLivePos((prev) => ({
        ltd: latitude,
        lng: longitude,
        heading: hdgNum ?? prev?.heading ?? 0,
      }));
      setGpsState({
        status: 'live',
        accuracyM: accM,
        lastSentAt: now,
        message: '',
      });

      const payload = {
        userId: captain._id,
        location: { ltd: latitude, lng: longitude },
        heading: hdgNum,
        accuracy: accM,
      };

      const sock = socketRef.current;
      if (sock?.connected) {
        sock.emit('update-location-captain', payload);
      }
      // Fallback HTTP sync whenever socket drops OR every 5s during an active ride
      const needsHttpFallback =
        !sock?.connected || (activeRideIdRef.current && now - lastHttpGpsRef.current >= 5000);
      if (needsHttpFallback && getCaptainToken()) {
        lastHttpGpsRef.current = now;
        captainApi.updateLocation(payload).catch(() => {});
      }
    },
    [captain?._id]
  );

  const startWatchGps = useCallback(
    (showToast = false, highAccuracy = true) => {
      if (!captain?._id) return;
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        const msg = `GPS blocked on plain HTTP (${window.location.origin}). Enable HTTPS or Chrome flag.`;
        setGpsState({ status: 'blocked-http', accuracyM: null, lastSentAt: null, message: msg });
        setIsStreamingGps(false);
        if (showToast) toast(msg, 'danger');
        return;
      }
      if (!navigator.geolocation) {
        const msg = 'Geolocation is not supported in this browser.';
        setGpsState({ status: 'error', accuracyM: null, lastSentAt: null, message: msg });
        setIsStreamingGps(false);
        if (showToast) toast(msg, 'danger');
        return;
      }
      if (watchIdRef.current != null && highAccuracy) return;

      if (watchIdRef.current != null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }

      setIsStreamingGps(true);
      setGpsState((prev) =>
        prev.status === 'live'
          ? prev
          : { status: 'waiting', accuracyM: null, lastSentAt: null, message: 'Acquiring GPS fix…' }
      );
      if (showToast && highAccuracy) toast('Broadcasting live device GPS…', 'transit');

      // Immediate coarse + fine fix so Rider sees captain pin without waiting
      if (highAccuracy) {
        navigator.geolocation.getCurrentPosition(
          publishPosition,
          () => {},
          { enableHighAccuracy: false, maximumAge: 10000, timeout: 7000 }
        );
        navigator.geolocation.getCurrentPosition(
          publishPosition,
          () => {},
          { enableHighAccuracy: true, maximumAge: 0, timeout: 9000 }
        );
      }

      watchIdRef.current = navigator.geolocation.watchPosition(
        publishPosition,
        (err) => {
          if (err.code === 1) {
            stopGpsStream();
            const msg = 'Location permission denied. Allow Location in Chrome settings.';
            setGpsState({ status: 'denied', accuracyM: null, lastSentAt: null, message: msg });
            if (showToast) toast(msg, 'danger');
            return;
          }
          // Temporarily use coarse Wi-Fi/cell fix indoors, then retry high-accuracy in 15s
          if (highAccuracy && (err.code === 2 || err.code === 3)) {
            startWatchGps(false, false);
            if (!gpsRetryTimerRef.current) {
              gpsRetryTimerRef.current = setTimeout(() => {
                gpsRetryTimerRef.current = null;
                if (captainStatusRef.current === 'active') {
                  if (watchIdRef.current != null) {
                    navigator.geolocation.clearWatch(watchIdRef.current);
                    watchIdRef.current = null;
                  }
                  startWatchGps(false, true);
                }
              }, 15000);
            }
            return;
          }
          setGpsState({
            status: 'error',
            accuracyM: null,
            lastSentAt: null,
            message: err.message || 'GPS signal lost — retrying…',
          });
        },
        highAccuracy
          ? { enableHighAccuracy: true, maximumAge: 1500, timeout: 15000 }
          : { enableHighAccuracy: false, maximumAge: 4000, timeout: 20000 }
      );

      // Android Chrome often throttles watchPosition during slow walking/short drives;
      // pulse a fresh high-accuracy fix every 3.5s while online & visible
      if (!gpsIntervalRef.current) {
        gpsIntervalRef.current = setInterval(() => {
          if (captainStatusRef.current !== 'active' || document.hidden) return;
          if (!navigator.geolocation || !window.isSecureContext) return;
          navigator.geolocation.getCurrentPosition(
            publishPosition,
            () => {},
            {
              enableHighAccuracy: true,
              maximumAge: activeRideIdRef.current ? 0 : 3000,
              timeout: 7000,
            }
          );
        }, 3500);
      }
    },
    [captain?._id, publishPosition, stopGpsStream, toast]
  );

  // Immediately send fresh GPS fix when captain returns to the app/tab on mobile
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden || captainStatusRef.current !== 'active') return;
      if (!navigator.geolocation || !window.isSecureContext) return;
      navigator.geolocation.getCurrentPosition(
        publishPosition,
        () => {},
        { enableHighAccuracy: true, maximumAge: 0, timeout: 7000 }
      );
      if (watchIdRef.current == null) {
        startWatchGpsRef.current?.(false);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [publishPosition]);

  const toggleStreamGps = useCallback(() => {
    if (isStreamingGps) {
      stopGpsStream();
      toast('Live GPS broadcasting paused', 'neutral');
      return;
    }
    startWatchGps(true);
  }, [isStreamingGps, stopGpsStream, startWatchGps, toast]);

  // Auto-start real watchPosition whenever captain is Online (just like Realtime Device Tracker)
  useEffect(() => {
    startWatchGpsRef.current = startWatchGps;
  }, [startWatchGps]);

  useEffect(() => {
    if (captain?.status === 'active') {
      startWatchGps(false);
    } else {
      stopGpsStream();
    }
  }, [captain?.status, captain?._id, startWatchGps, stopGpsStream]);

  return (
    <CaptainStoreContext.Provider
      value={{
        theme,
        toggleTheme,
        captain,
        setCaptain,
        authReady,
        dbConnected,
        pendingRides,
        activeRide,
        earningsData,
        tripHistory,
        chatMessages,
        livePos,
        isStreamingGps,
        gpsState,
        toasts,
        toast,
        login,
        register,
        logout,
        refreshData,
        toggleOnlineStatus,
        acceptRide,
        skipRide,
        markArrived,
        startRide,
        endRide,
        cancelActiveRide,
        submitRiderReview,
        reviewTarget,
        setReviewTarget,
        sendMessage,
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
        requestPayout,
        updateDocument,
        toggleStreamGps,
      }}
    >
      {children}
    </CaptainStoreContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCaptainStore() {
  const ctx = useContext(CaptainStoreContext);
  if (!ctx) throw new Error('useCaptainStore must be used inside CaptainStoreProvider');
  return ctx;
}
