import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  MapPin,
  MessageSquare,
  Send,
  X,
  Star,
  Navigation,
  ShieldCheck,
  RefreshCw,
  Phone,
  XCircle,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import CaptainLayout from '../components/CaptainLayout';
import CaptainMap from '../components/CaptainMap';
import CallModal from '../components/CallModal';
import CancelRideModal from '../components/CancelRideModal';
import RateRiderModal from '../components/RateRiderModal';
import { useCaptainStore } from '../context/CaptainStoreContext';
import { formatINR } from '../services/api';

export default function HomePage() {
  const {
    captain,
    pendingRides,
    activeRide,
    earningsData,
    chatMessages,
    gpsState,
    toggleOnlineStatus,
    acceptRide,
    skipRide,
    markArrived,
    startRide,
    endRide,
    reviewTarget,
    setReviewTarget,
    sendMessage,
    startCall,
    refreshData,
  } = useCaptainStore();

  const [otpInput, setOtpInput] = useState('');
  const [showChat, setShowChat] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [chatText, setChatText] = useState('');
  const [starting, setStarting] = useState(false);

  const isOnline = captain?.status === 'active';
  const gpsBlocked = gpsState?.status === 'blocked-http' || gpsState?.status === 'denied' || gpsState?.status === 'error';
  const gpsBadge =
    gpsState?.status === 'live'
      ? `GPS live${gpsState.accuracyM != null ? ` · ±${gpsState.accuracyM}m` : ''}`
      : gpsState?.status === 'waiting'
      ? 'Acquiring GPS…'
      : gpsState?.status === 'blocked-http'
      ? 'GPS blocked on HTTP'
      : gpsState?.status === 'denied'
      ? 'Location permission denied'
      : gpsState?.status === 'error'
      ? 'GPS signal lost'
      : null;

  // Auto-minimize rider details when ride is accepted or trip starts so driver has full map view
  useEffect(() => {
    if (!activeRide?._id) {
      setDetailsExpanded(false);
      return;
    }
    if (activeRide.status === 'accepted' || activeRide.status === 'ongoing') {
      setDetailsExpanded(false);
    } else if (activeRide.status === 'arrived') {
      setDetailsExpanded(true);
    }
  }, [activeRide?._id, activeRide?.status]);

  const handleStart = async (e) => {
    e.preventDefault();
    if (otpInput.length < 4) return;
    setStarting(true);
    const ok = await startRide(otpInput);
    if (ok) setOtpInput('');
    setStarting(false);
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    await sendMessage(chatText);
    setChatText('');
  };

  return (
    <CaptainLayout fullBleed>
      <div className="absolute inset-0 top-14" style={{ zIndex: 0 }}>
        <CaptainMap />
      </div>

      {/* Left Floating Dispatch Workbench (sits cleanly above mobile bottom nav) */}
      <div className="fixed inset-x-0 bottom-16 z-[520] lg:inset-x-auto lg:bottom-auto lg:left-6 lg:top-20 lg:w-[410px] pointer-events-none">
        <div className="pointer-events-auto rf-panel shadow-sheet rounded-t-[26px] lg:rounded-2xl max-h-[calc(82vh-4rem)] lg:max-h-[calc(100vh-6.5rem)] flex flex-col overflow-hidden">
          {activeRide && !detailsExpanded ? (
            /* MINIMIZED ACTIVE RIDE BAR — keeps map wide open after accepting */
            <div className="px-4 pt-2 pb-4 space-y-2.5">
              <button
                type="button"
                onClick={() => setDetailsExpanded(true)}
                className="w-full flex flex-col items-center justify-center gap-0.5 py-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                aria-label="Expand rider details"
              >
                <span className="w-10 h-1 rounded-full bg-[var(--line-strong)]" />
                <span className="text-[10px] font-semibold inline-flex items-center gap-0.5">
                  Show rider details <ChevronUp className="w-3 h-3" />
                </span>
              </button>

              <div className="flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setDetailsExpanded(true)}
                  className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                >
                  <div className="w-9 h-9 rounded-full bg-[var(--ink)] text-[var(--bg)] font-bold text-[12px] flex items-center justify-center shrink-0">
                    {(activeRide.user?.fullname?.firstname?.[0] || 'R').toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.05em] text-transit">
                      <span className="w-1.5 h-1.5 rounded-full bg-transit animate-pulse" />
                      {activeRide.status === 'accepted'
                        ? 'Heading to pickup'
                        : activeRide.status === 'arrived'
                        ? 'Waiting for PIN'
                        : 'Trip in progress'}
                    </div>
                    <div className="text-[14px] font-extrabold truncate tabular-nums">
                      {activeRide.user?.fullname?.firstname || 'Rider'} · {formatINR(activeRide.fare)}
                    </div>
                    {gpsBadge && (
                      <div className={`text-[10.5px] font-semibold truncate tabular-nums ${gpsBlocked ? 'text-danger' : 'text-[var(--ink-muted)]'}`}>
                        {gpsBadge}
                      </div>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={startCall}
                    aria-label="Call rider"
                    className="w-9 h-9 rounded-xl rf-btn-secondary flex items-center justify-center"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowChat(true)}
                    aria-label="Chat with rider"
                    className="relative w-9 h-9 rounded-xl rf-btn-secondary flex items-center justify-center"
                  >
                    <MessageSquare className="w-4 h-4" />
                    {chatMessages.length > 0 && (
                      <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-transit" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailsExpanded(true)}
                    aria-label="Expand details"
                    className="w-9 h-9 rounded-xl rf-btn-secondary flex items-center justify-center"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {activeRide.status === 'accepted' && (
                <button
                  type="button"
                  onClick={markArrived}
                  className="rf-btn-primary w-full py-2.5 rounded-xl text-[13px] font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Navigation className="w-3.5 h-3.5" /> Mark Arrived at Pickup
                </button>
              )}
              {activeRide.status === 'arrived' && (
                <button
                  type="button"
                  onClick={() => setDetailsExpanded(true)}
                  className="w-full py-2.5 rounded-xl bg-transit text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Enter Rider Start PIN
                </button>
              )}
              {activeRide.status === 'ongoing' && (
                <button
                  type="button"
                  onClick={endRide}
                  className="rf-btn-primary w-full py-2.5 rounded-xl text-[13px] font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Complete Trip · {formatINR(activeRide.fare)}
                </button>
              )}
              {gpsBlocked && gpsState?.message && (
                <div className="px-3 py-2 rounded-lg bg-danger-light text-danger border border-danger-border dark:bg-[#2A1515] dark:text-[#FCA5A5] dark:border-[#5C2424] text-[11px] font-semibold leading-snug">
                  {gpsState.message}
                  {gpsState.status === 'blocked-http' && (
                    <div className="mt-1 font-mono text-[10px] opacity-90">
                      Add {window.location.origin} in chrome://flags/#unsafely-treat-insecure-origin-as-secure
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
          <div className="p-5 overflow-y-auto space-y-4">
            {activeRide && (
              <button
                type="button"
                onClick={() => setDetailsExpanded(false)}
                className="w-full -mt-2 mb-1 py-1 flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
                aria-label="Minimize rider details to view map"
              >
                <ChevronDown className="w-3.5 h-3.5" /> Minimize to view map
              </button>
            )}
            {/* Captain Header & Live Earnings Strip */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                  {captain?.vehicle?.model} · {captain?.vehicle?.plate}
                </div>
                <h1 className="text-[20px] font-extrabold tracking-[-0.025em] flex items-center gap-2 flex-wrap">
                  <span>{captain?.fullname?.firstname} {captain?.fullname?.lastname}</span>
                  <Link
                    to="/profile"
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-stone)] border rf-divider text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  >
                    Edit profile
                  </Link>
                </h1>
                {isOnline && gpsBadge && (
                  <div
                    className={`mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-semibold tabular-nums ${
                      gpsBlocked ? 'text-danger' : 'text-transit'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        gpsBlocked ? 'bg-danger' : 'bg-transit animate-pulse'
                      }`}
                    />
                    {gpsBadge}
                  </div>
                )}
              </div>
              <div className="text-right tabular-nums">
                <div className="text-[10.5px] font-bold uppercase text-[var(--ink-muted)]">Today</div>
                <div className="text-[20px] font-extrabold text-transit">
                  {formatINR(earningsData?.summary?.todayEarnings || 0)}
                </div>
              </div>
            </div>

            {isOnline && gpsBlocked && gpsState?.message && (
              <div className="px-3 py-2 rounded-xl bg-danger-light text-danger border border-danger-border dark:bg-[#2A1515] dark:text-[#FCA5A5] dark:border-[#5C2424] text-[11px] font-semibold leading-snug">
                {gpsState.message}
                {gpsState.status === 'blocked-http' && (
                  <div className="mt-1 font-mono text-[10px] opacity-90">
                    Add {window.location.origin} in chrome://flags/#unsafely-treat-insecure-origin-as-secure
                  </div>
                )}
              </div>
            )}

            {/* ACTIVE TRIP VIEW */}
            {activeRide ? (
              <div className="space-y-3.5 pt-2 border-t rf-divider">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-transit">
                    <span className="w-2 h-2 rounded-full bg-transit animate-pulse" />
                    {activeRide.status === 'accepted'
                      ? 'Heading to pickup'
                      : activeRide.status === 'arrived'
                      ? 'Waiting for rider PIN'
                      : 'Trip in progress'}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[var(--ink-muted)]">
                    #{activeRide.rideCode || activeRide._id.slice(-5)}
                  </span>
                </div>

                {/* Rider Card */}
                <div className="p-3.5 rounded-xl bg-[var(--bg-stone)] border rf-divider flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[var(--ink)] text-[var(--bg)] font-bold text-[13px] flex items-center justify-center shrink-0">
                      {(activeRide.user?.fullname?.firstname?.[0] || 'R').toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-extrabold truncate">
                        {activeRide.user?.fullname?.firstname} {activeRide.user?.fullname?.lastname}
                      </div>
                      <div className="text-[11.5px] text-[var(--ink-muted)] uppercase font-semibold">
                        {activeRide.paymentMethod} · {activeRide.category}
                      </div>
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <div className="text-[17px] font-extrabold">{formatINR(activeRide.fare)}</div>
                    <div className="text-[10.5px] font-semibold text-transit">
                      Net {formatINR(Math.round((activeRide.fare || 0) * 0.85))}
                    </div>
                  </div>
                </div>

                {/* Route Summary */}
                <div className="p-3 rounded-xl border rf-divider space-y-2 text-[12.5px]">
                  <div className="flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-transit mt-1 shrink-0" />
                    <span className="font-semibold">{activeRide.pickup}</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-[3px] bg-[var(--ink)] mt-1 shrink-0" />
                    <span className="font-semibold">{activeRide.destination}</span>
                  </div>
                  {activeRide.note && (
                    <div className="pt-1.5 border-t rf-divider text-[11.5px] text-[var(--ink-soft)]">
                      Note: <span className="font-bold text-[var(--ink)]">{activeRide.note}</span>
                    </div>
                  )}
                </div>

                {/* WebRTC Call + Chat (live GPS streams automatically while online) */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={startCall}
                    className="py-2.5 px-2 rounded-xl rf-btn-secondary text-[12px] font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5" /> Call Rider
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowChat((v) => !v)}
                    className="py-2.5 px-2 rounded-xl rf-btn-secondary text-[12px] font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Chat ({chatMessages.length})
                  </button>
                </div>

                {/* Stage-specific Primary Action */}
                {activeRide.status === 'accepted' && (
                  <button
                    type="button"
                    onClick={markArrived}
                    className="rf-btn-primary w-full py-3.5 rounded-xl text-[14px] font-bold inline-flex items-center justify-center gap-2"
                  >
                    <Navigation className="w-4 h-4" /> Mark Arrived at Pickup
                  </button>
                )}

                {activeRide.status === 'arrived' && (
                  <form onSubmit={handleStart} className="space-y-2.5">
                    <label htmlFor="ride-otp-input" className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                      Enter Rider 4-Digit Start PIN
                    </label>
                    <input
                      id="ride-otp-input"
                      type="text"
                      maxLength={4}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="••••"
                      className="rf-input w-full px-4 py-3 rounded-xl text-center font-mono text-[22px] font-bold tracking-[0.35em]"
                    />
                    <button
                      type="submit"
                      disabled={otpInput.length < 4 || starting}
                      className="w-full py-3.5 rounded-xl bg-transit text-white font-bold text-[14px] disabled:opacity-40 inline-flex items-center justify-center gap-2"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {starting ? 'Verifying…' : 'Verify PIN & Start Trip'}
                    </button>
                  </form>
                )}

                {activeRide.status === 'ongoing' && (
                  <button
                    type="button"
                    onClick={endRide}
                    className="rf-btn-primary w-full py-3.5 rounded-xl text-[14px] font-bold inline-flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Complete Trip · Collect {formatINR(activeRide.fare)}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowCancel(true)}
                  className="w-full py-2.5 rounded-xl rf-btn-secondary text-[12.5px] font-bold text-danger hover:bg-danger-light hover:border-danger-border dark:hover:bg-[#2A1515] dark:hover:border-[#5C2424] inline-flex items-center justify-center gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5" /> Cancel Ride / Report Rude Behavior
                </button>
              </div>
            ) : (
              /* PENDING DISPATCH QUEUE */
              <div className="space-y-3 pt-2 border-t rf-divider">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    Incoming Requests ({pendingRides.length})
                  </span>
                  <button
                    type="button"
                    onClick={refreshData}
                    className="text-[11.5px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)] inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> Refresh
                  </button>
                </div>

                {!isOnline ? (
                  <div className="p-5 rounded-xl border border-dashed rf-divider text-center space-y-3">
                    <div className="text-[14px] font-bold">You are currently offline</div>
                    <p className="text-[12px] text-[var(--ink-muted)]">
                      Go online to receive live ride requests from riders.
                    </p>
                    <button
                      type="button"
                      onClick={toggleOnlineStatus}
                      className="px-4 py-2 rounded-xl bg-transit text-white text-[13px] font-bold"
                    >
                      Go Online
                    </button>
                  </div>
                ) : pendingRides.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed rf-divider text-center space-y-1.5">
                    <div className="text-[13.5px] font-bold">
                      Scanning for {(captain?.vehicle?.vehicleType || 'matching').toUpperCase()} rides…
                    </div>
                    <p className="text-[12px] text-[var(--ink-muted)]">
                      Only ride requests matching your registered vehicle will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {pendingRides.map((r) => (
                      <div key={r._id} className="p-3.5 rounded-xl bg-[var(--bg-stone)] border rf-divider space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[13.5px] font-extrabold">
                                {r.user?.fullname?.firstname || 'Rider'}
                              </span>
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--bg)] border rf-divider">
                                {r.category} · {r.vehicleType}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--ink-muted)] mt-0.5 inline-flex items-center gap-1">
                              <Star className="w-3 h-3 fill-signal-dot text-signal-dot" />
                              {r.user?.rating != null ? r.user.rating : 'New'} · {((r.distance || 0) / 1000).toFixed(1)} km · {r.paymentMethod?.toUpperCase()}
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="text-[18px] font-extrabold leading-none">{formatINR(r.fare)}</div>
                            <div className="text-[10px] font-bold text-transit mt-0.5">
                              Earn {formatINR(Math.round((r.fare || 0) * 0.85))}
                            </div>
                          </div>
                        </div>

                        <div className="text-[12px] space-y-1">
                          <div className="flex items-center gap-2 truncate">
                            <MapPin className="w-3 h-3 text-transit shrink-0" />
                            <span className="truncate font-semibold">{r.pickup}</span>
                          </div>
                          <div className="flex items-center gap-2 truncate">
                            <MapPin className="w-3 h-3 text-[var(--ink)] shrink-0" />
                            <span className="truncate font-semibold">{r.destination}</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => skipRide(r._id)}
                            className="py-2 rounded-lg rf-btn-secondary text-[12px] font-semibold"
                          >
                            Skip
                          </button>
                          <button
                            type="button"
                            onClick={() => acceptRide(r._id)}
                            className="col-span-2 py-2 rounded-lg bg-transit text-white font-bold text-[12.5px] hover:opacity-95"
                          >
                            Accept Ride
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          )}
        </div>
      </div>

      {/* Live Chat Modal */}
      {showChat && activeRide && (
        <div
          className="fixed inset-0 z-[900] bg-black/35 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowChat(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm h-[65vh] sm:h-[460px] rounded-t-3xl sm:rounded-2xl rf-panel shadow-sheet flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b rf-divider flex items-center justify-between">
              <div className="font-bold text-[14px]">Chat with {activeRide.user?.fullname?.firstname || 'Rider'}</div>
              <button type="button" onClick={() => setShowChat(false)} aria-label="Close chat">
                <X className="w-4 h-4 text-[var(--ink-muted)]" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {chatMessages.length === 0 ? (
                <div className="text-center text-[12px] text-[var(--ink-muted)] py-8">
                  No messages yet.
                </div>
              ) : (
                chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.sender === 'captain' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] px-3 py-2 rounded-2xl text-[13px] ${
                        m.sender === 'captain'
                          ? 'bg-[var(--ink)] text-[var(--bg)]'
                          : 'bg-[var(--bg-stone)] border rf-divider'
                      }`}
                    >
                      {m.text}
                    </div>
                    <span className="text-[10px] text-[var(--ink-muted)] mt-0.5">{m.time}</span>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendChat} className="p-3 border-t rf-divider flex gap-2">
              <input
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Message rider…"
                className="rf-input flex-1 px-3 py-2 rounded-xl text-[13px]"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="w-10 h-10 rounded-xl rf-btn-primary flex items-center justify-center"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
      <CallModal />
      {showCancel && <CancelRideModal onClose={() => setShowCancel(false)} />}
      {reviewTarget && <RateRiderModal ride={reviewTarget} onClose={() => setReviewTarget(null)} />}
    </CaptainLayout>
  );
}
