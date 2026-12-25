import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import {
  API_BASE_URL,
  captainApi,
  getCaptainToken,
  setCaptainToken,
} from '../services/api';

const CaptainStoreContext = createContext(null);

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
  const [toasts, setToasts] = useState([]);
  const [callState, setCallState] = useState(null);

  const socketRef = useRef(null);
  const watchIdRef = useRef(null);
  const captainStatusRef = useRef(null);
  const startWatchGpsRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const pendingOfferRef = useRef(null);
  const pendingIceRef = useRef([]);

  const cleanupMedia = useCallback(() => {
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
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    pendingOfferRef.current = null;
    pendingIceRef.current = [];
  }, []);

  const createPeerConnection = useCallback(async (rideId) => {
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      throw new Error('Browser does not support microphone/WebRTC calling');
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
      if (remoteAudioRef.current && event.streams?.[0]) {
        remoteAudioRef.current.srcObject = event.streams[0];
        remoteAudioRef.current.play?.().catch(() => {});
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
    const peerName = `${activeRide.user?.fullname?.firstname || ''} ${activeRide.user?.fullname?.lastname || ''}`.trim() || 'Rider';
    setCallState({ rideId, peerName, status: 'calling', muted: false, error: null });
    try {
      const pc = await createPeerConnection(rideId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current.emit('call:offer', { rideId, sdp: offer });
    } catch (err) {
      cleanupMedia();
      setCallState({ rideId, peerName, status: 'error', muted: false, error: err.message || 'Microphone access denied' });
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
      setCallState((prev) => (prev ? { ...prev, status: 'error', error: err.message || 'Could not answer call' } : null));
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

  const toast = useCallback((message, tone = 'neutral') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3400);
  }, []);

  const stopGpsStream = useCallback(() => {
    if (watchIdRef.current != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsStreamingGps(false);
  }, []);

  const refreshData = useCallback(async () => {
    if (!getCaptainToken()) return;
    try {
      const [pendRes, actRes, earnRes, histRes] = await Promise.all([
        captainApi.getPendingRides(true),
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
      setCallState({ rideId, peerName: fromName || 'Rider', status: 'incoming', muted: false, error: null });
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

    s.on('call:error', ({ message }) => {
      cleanupMedia();
      setCallState((prev) => (prev ? { ...prev, status: 'error', error: message || 'Peer offline' } : null));
    });

    s.on('new-ride', (ride) => {
      setPendingRides((prev) => (prev.some((r) => r._id === ride._id) ? prev : [ride, ...prev]));
      toast(`New ride request · ₹${ride.fare} (${ride.pickup})`, 'transit');
    });

    s.on('ride-taken', ({ rideId }) => {
      setPendingRides((prev) => prev.filter((r) => String(r._id) !== String(rideId)));
    });

    s.on('ride-cancelled', ({ reason }) => {
      stopGpsStream();
      setActiveRide(null);
      setChatMessages([]);
      toast(`Rider cancelled: ${reason || 'Cancelled'}`, 'danger');
      refreshData();
    });

    s.on('ride-message', ({ msg }) => {
      if (msg) setChatMessages((prev) => [...prev, msg]);
    });

    const pollId = setInterval(() => {
      captainApi
        .getPendingRides(true)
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
  }, [captain?._id, refreshData, cleanupMedia, stopGpsStream, toast]);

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
      toast('Captain account registered', 'transit');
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
      stopGpsStream();
      const res = await captainApi.markArrived(activeRide._id);
      setActiveRide(res.data);
      toast('Rider notified — ask for 4-digit PIN', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Could not mark arrived', 'danger');
      refreshData();
    }
  }, [activeRide, stopGpsStream, toast, refreshData]);

  const startRide = useCallback(
    async (otp) => {
      if (!activeRide) return false;
      try {
        const res = await captainApi.startRide(activeRide._id, otp);
        setActiveRide(res.data);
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
      stopGpsStream();
      const res = await captainApi.endRide(activeRide._id);
      const earned = Math.round((res.data.fare || 0) * 0.85);
      setActiveRide(null);
      setChatMessages([]);
      toast(`Trip completed · Earned ₹${earned} net`, 'transit');
      refreshData();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not complete trip', 'danger');
      refreshData();
    }
  }, [activeRide, stopGpsStream, toast, refreshData]);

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

  // Real device GPS streaming via navigator.geolocation.watchPosition -> Socket.IO!
  const startWatchGps = useCallback(
    (showToast = false) => {
      if (!captain?._id || !socketRef.current || !navigator.geolocation) return;
      if (watchIdRef.current != null) return;

      setIsStreamingGps(true);
      if (showToast) toast('Broadcasting live device GPS…', 'transit');

      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          const { latitude, longitude, heading } = position.coords;
          setLivePos({ ltd: latitude, lng: longitude });
          socketRef.current?.emit('update-location-captain', {
            userId: captain._id,
            location: { ltd: latitude, lng: longitude },
            heading: Number.isFinite(heading) ? Math.round(heading) : null,
          });
        },
        (err) => {
          stopGpsStream();
          if (showToast) toast(`GPS unavailable: ${err.message}`, 'danger');
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 }
      );
    },
    [captain?._id, stopGpsStream, toast]
  );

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
    if (captain?.status === 'active' && socketRef.current?.connected) {
      startWatchGps(false);
    } else if (captain?.status !== 'active') {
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
        sendMessage,
        callState,
        startCall,
        answerCall,
        rejectCall,
        hangupCall,
        toggleCallMute,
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

export function useCaptainStore() {
  const ctx = useContext(CaptainStoreContext);
  if (!ctx) throw new Error('useCaptainStore must be used inside CaptainStoreProvider');
  return ctx;
}
