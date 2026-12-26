import React, { useEffect, useState } from 'react';
import { Phone, PhoneOff, Mic, MicOff, ShieldCheck, Circle, Square, Download, Music, Volume2, VolumeX } from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';
import {
  startRingback,
  startRingtone,
  stopCallTone,
  resumeCallTone,
  setCallerTuneMuted,
  isCallerTuneMuted,
} from '../../utils/callAudio';

function formatElapsed(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function CallModal() {
  const {
    callState,
    answerCall,
    rejectCall,
    hangupCall,
    toggleCallMute,
    isRecordingCall,
    recordingElapsed,
    lastCallRecording,
    startCallRecording,
    clearCallRecording,
    remoteAudioRef,
  } = useRiderStore();
  const [elapsed, setElapsed] = useState(0);
  const [tuneMuted, setTuneMuted] = useState(() => isCallerTuneMuted());

  useEffect(() => {
    if (callState?.status !== 'connected') {
      setElapsed(0);
      return undefined;
    }
    const id = setInterval(() => setElapsed((prev) => prev + 1), 1000);
    return () => clearInterval(id);
  }, [callState?.status]);

  // RideFlow branded caller tune (outgoing) & clear ringtone + vibration (incoming)
  useEffect(() => {
    if (callState?.status === 'calling') {
      startRingback({ targetRole: 'captain' });
    } else if (callState?.status === 'incoming') {
      startRingtone();
    } else {
      stopCallTone();
    }
    return () => stopCallTone();
  }, [callState?.status]);

  const toggleTuneMute = () => {
    const next = !tuneMuted;
    setTuneMuted(next);
    setCallerTuneMuted(next);
  };

  if (!callState && !lastCallRecording) return null;

  // Post-call playback & download view when a recording was saved
  if (!callState && lastCallRecording) {
    return (
      <div className="fixed inset-0 z-[950] bg-black/50 flex items-center justify-center p-4">
        <div className="w-full max-w-xs rounded-2xl rf-panel shadow-sheet p-5 text-center space-y-4">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-transit-light text-transit border border-transit-border text-[10.5px] font-bold uppercase tracking-[0.06em]">
            <ShieldCheck className="w-3.5 h-3.5" />
            Recording Saved
          </div>

          <div className="space-y-1">
            <h3 className="text-[17px] font-extrabold text-[var(--ink)]">Call Recording</h3>
            <p className="text-[12px] text-[var(--ink-muted)] tabular-nums">
              {formatElapsed(lastCallRecording.durationSec)} · {lastCallRecording.sizeKb} KB · Local device copy
            </p>
          </div>

          <audio controls src={lastCallRecording.url} className="w-full h-10" />

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={clearCallRecording}
              className="py-2.5 rounded-xl rf-btn-secondary font-bold text-[13px]"
            >
              Close
            </button>
            <a
              href={lastCallRecording.url}
              download={lastCallRecording.filename}
              className="py-2.5 rounded-xl rf-btn-primary font-bold text-[13px] inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Download
            </a>
          </div>
        </div>
      </div>
    );
  }

  const isIncoming = callState.status === 'incoming';
  const isConnected = callState.status === 'connected';
  const isError = callState.status === 'error';

  return (
    <div onClick={resumeCallTone} className="fixed inset-0 z-[950] bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-xs rounded-2xl rf-panel shadow-sheet p-6 text-center space-y-5">
        <div className="flex flex-col items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-stone)] border rf-divider text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--ink-soft)]">
            <ShieldCheck className="w-3.5 h-3.5 text-transit" />
            Masked WebRTC Call
          </div>
          {callState.peerRecording && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-danger-light text-danger border border-danger-border dark:bg-[#2A1515] dark:text-[#FCA5A5] dark:border-[#5C2424] text-[11px] font-bold">
              <span className="w-2 h-2 rounded-full bg-danger animate-pulse" />
              Sarathi is recording this call
            </div>
          )}
          {isRecordingCall && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-danger-light text-danger border border-danger-border dark:bg-[#2A1515] dark:text-[#FCA5A5] dark:border-[#5C2424] text-[11px] font-bold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-danger animate-pulse" />
              REC {formatElapsed(recordingElapsed)}
            </div>
          )}
        </div>

        <div className="space-y-1">
          <div className="w-16 h-16 mx-auto rounded-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center text-[22px] font-extrabold">
            {(callState.peerName?.[0] || 'C').toUpperCase()}
          </div>
          <h3 className="text-[19px] font-extrabold text-[var(--ink)] pt-2">
            {callState.peerName || 'Sarathi'}
          </h3>
          <p
            className={`text-[13px] font-semibold tabular-nums ${
              isConnected ? 'text-transit' : isError ? 'text-danger' : 'text-[var(--ink-muted)]'
            }`}
          >
            {isIncoming
              ? 'Incoming masked voice call…'
              : callState.status === 'calling'
              ? 'Connecting to Sarathi…'
              : isConnected
              ? `Connected · ${formatElapsed(elapsed)}`
              : callState.error || 'Call ended'}
          </p>
          {callState.status === 'calling' && (
            <button
              type="button"
              onClick={toggleTuneMute}
              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-transit-light text-transit border border-transit-border text-[11px] font-semibold hover:opacity-90"
            >
              <Music className={`w-3 h-3 ${tuneMuted ? 'opacity-50' : 'animate-pulse'}`} />
              <span>{tuneMuted ? 'Caller tune muted' : 'RideFlow caller tune'}</span>
              {tuneMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            </button>
          )}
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
          <div className="space-y-2.5">
            {callState.errorCode === 'INSECURE_CONTEXT' && (
              <div className="p-3 rounded-xl bg-[var(--bg-stone)] border rf-divider text-left text-[11.5px] text-[var(--ink-soft)] space-y-1.5">
                <div className="font-bold text-[var(--ink)]">Quick fix on Android Chrome:</div>
                <div>
                  1. Open <span className="font-mono text-[10.5px]">chrome://flags/#unsafely-treat-insecure-origin-as-secure</span>
                </div>
                <div>
                  2. Add <span className="font-mono text-[10.5px]">{typeof window !== 'undefined' ? window.location.origin : ''}</span> → Enable → Relaunch.
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={hangupCall}
              className="w-full py-3 rounded-xl rf-btn-secondary font-bold text-[13px]"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={toggleCallMute}
              aria-label={callState.muted ? 'Unmute microphone' : 'Mute microphone'}
              title={callState.muted ? 'Unmute' : 'Mute'}
              className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
                callState.muted
                  ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                  : 'rf-btn-secondary'
              }`}
            >
              {callState.muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {isConnected && (
              <button
                type="button"
                onClick={startCallRecording}
                aria-label={isRecordingCall ? 'Stop recording' : 'Record call'}
                title={isRecordingCall ? 'Stop recording' : 'Record call'}
                className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
                  isRecordingCall
                    ? 'bg-danger-light text-danger border-danger-border dark:bg-[#2A1515] dark:text-[#FCA5A5] dark:border-[#5C2424]'
                    : 'rf-btn-secondary'
                }`}
              >
                {isRecordingCall ? (
                  <Square className="w-4 h-4 fill-current" />
                ) : (
                  <Circle className="w-5 h-5 fill-danger text-danger" />
                )}
              </button>
            )}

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
