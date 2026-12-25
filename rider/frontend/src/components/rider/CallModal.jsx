import React, { useEffect, useState } from 'react';
import { Phone, PhoneOff, Mic, MicOff, ShieldCheck } from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';

function formatElapsed(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function CallModal() {
  const { callState, answerCall, rejectCall, hangupCall, toggleCallMute, remoteAudioRef } = useRiderStore();
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (callState?.status !== 'connected') {
      setElapsed(0);
      return undefined;
    }
    const id = setInterval(() => setElapsed((prev) => prev + 1), 1000);
    return () => clearInterval(id);
  }, [callState?.status]);

  if (!callState) return null;

  const isIncoming = callState.status === 'incoming';
  const isConnected = callState.status === 'connected';
  const isError = callState.status === 'error';

  return (
    <div className="fixed inset-0 z-[950] bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-xs rounded-2xl rf-panel shadow-sheet p-6 text-center space-y-5">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-stone)] border rf-divider text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--ink-soft)]">
          <ShieldCheck className="w-3.5 h-3.5 text-transit" />
          Masked WebRTC Call
        </div>

        <div className="space-y-1">
          <div className="w-16 h-16 mx-auto rounded-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center text-[22px] font-extrabold">
            {(callState.peerName?.[0] || 'C').toUpperCase()}
          </div>
          <h3 className="text-[19px] font-extrabold text-[var(--ink)] pt-2">
            {callState.peerName || 'Captain'}
          </h3>
          <p
            className={`text-[13px] font-semibold tabular-nums ${
              isConnected ? 'text-transit' : isError ? 'text-danger' : 'text-[var(--ink-muted)]'
            }`}
          >
            {isIncoming
              ? 'Incoming masked voice call…'
              : callState.status === 'calling'
              ? 'Calling captain…'
              : isConnected
              ? `Connected · ${formatElapsed(elapsed)}`
              : callState.error || 'Call ended'}
          </p>
        </div>

        <audio ref={remoteAudioRef} autoPlay className="hidden" />

        {isIncoming ? (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={rejectCall}
              className="py-3 rounded-xl bg-danger text-white font-bold text-[13px] inline-flex items-center justify-center gap-1.5 hover:opacity-90"
            >
              <PhoneOff className="w-4 h-4" /> Decline
            </button>
            <button
              type="button"
              onClick={answerCall}
              className="py-3 rounded-xl bg-transit text-white font-bold text-[13px] inline-flex items-center justify-center gap-1.5 hover:opacity-90"
            >
              <Phone className="w-4 h-4" /> Answer
            </button>
          </div>
        ) : isError ? (
          <button
            type="button"
            onClick={hangupCall}
            className="w-full py-3 rounded-xl rf-btn-secondary font-bold text-[13px]"
          >
            Close
          </button>
        ) : (
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={toggleCallMute}
              aria-label={callState.muted ? 'Unmute microphone' : 'Mute microphone'}
              className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
                callState.muted
                  ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                  : 'rf-btn-secondary'
              }`}
            >
              {callState.muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={hangupCall}
              aria-label="End call"
              className="px-6 h-12 rounded-full bg-danger text-white font-bold text-[13px] inline-flex items-center gap-2 hover:opacity-90"
            >
              <PhoneOff className="w-4 h-4" /> End
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
