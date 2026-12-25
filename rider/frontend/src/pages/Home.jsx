import React, { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ChevronUp, ChevronDown } from 'lucide-react';
import RiderLayout from '../components/rider/RiderLayout';
import RideFlowMap from '../components/rider/RideFlowMap';
import SearchPanel from '../components/rider/SearchPanel';
import VehicleSelectPanel from '../components/rider/VehicleSelectPanel';
import MatchingPanel from '../components/rider/MatchingPanel';
import ActiveRidePanel from '../components/rider/ActiveRidePanel';
import CompletedRideModal from '../components/rider/CompletedRideModal';
import ChatDrawer from '../components/rider/ChatDrawer';
import SafetyModal from '../components/rider/SafetyModal';
import ShareTripModal from '../components/rider/ShareTripModal';
import SplitFareModal from '../components/rider/SplitFareModal';
import CancelRideModal from '../components/rider/CancelRideModal';
import CallModal from '../components/rider/CallModal';
import { useRiderStore } from '../context/RiderStoreContext';

export default function Home() {
  const { bookingStage, activeRide } = useRiderStore();

  const [mobileExpanded, setMobileExpanded] = useState(true);
  const [showChat, setShowChat] = useState(false);
  const [showSafety, setShowSafety] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showSplit, setShowSplit] = useState(false);
  const [showCancel, setShowCancel] = useState(false);

  const effectiveStage = activeRide
    ? activeRide.status === 'pending'
      ? 'matching'
      : 'riding'
    : bookingStage;

  const panelContent = () => {
    switch (effectiveStage) {
      case 'select':
        return <VehicleSelectPanel />;
      case 'matching':
        return <MatchingPanel />;
      case 'riding':
        return (
          <ActiveRidePanel
            onOpenChat={() => setShowChat(true)}
            onOpenSafety={() => setShowSafety(true)}
            onOpenShare={() => setShowShare(true)}
            onOpenSplit={() => setShowSplit(true)}
            onOpenCancel={() => setShowCancel(true)}
          />
        );
      case 'search':
      default:
        return <SearchPanel />;
    }
  };

  return (
    <RiderLayout fullBleedMap>
      {/* Full-bleed Interactive Map */}
      <div className="absolute inset-0 top-14" style={{ zIndex: 0 }}>
        <RideFlowMap showControls />
      </div>

      {/* Floating Desktop Workbench (Left) / Mobile Bottom Sheet */}
      <div
        className="
          fixed inset-x-0 bottom-0 z-[520]
          lg:inset-x-auto lg:bottom-auto lg:left-6 lg:top-20 lg:w-[412px]
          pointer-events-none
        "
      >
        <div
          className="
            pointer-events-auto bg-[var(--bg)] border rf-divider shadow-sheet
            rounded-t-[26px] lg:rounded-2xl
            w-full flex flex-col
            max-h-[82vh] lg:max-h-[calc(100vh-6.5rem)]
          "
        >
          {/* Mobile Collapse Handle */}
          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            className="lg:hidden w-full py-2 flex flex-col items-center justify-center gap-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] shrink-0"
            aria-label="Toggle booking sheet"
          >
            <span className="w-10 h-1 rounded-full bg-[var(--line-strong)]" />
            <span className="text-[10px] font-semibold inline-flex items-center gap-0.5 mt-0.5">
              {mobileExpanded ? (
                <>Hide <ChevronDown className="w-3 h-3" /></>
              ) : (
                <>Show booking panel <ChevronUp className="w-3 h-3" /></>
              )}
            </span>
          </button>

          {/* Clean Stage Body (pure CSS entrance — avoids Chromium/Framer GPU blank repaint over Leaflet) */}
          <div
            className={`px-4 pb-5 pt-1 lg:p-5 flex-1 min-h-0 flex flex-col ${
              effectiveStage === 'select' ? 'overflow-hidden' : 'overflow-y-auto'
            } ${mobileExpanded ? 'flex' : 'hidden lg:flex'}`}
          >
            <div key={effectiveStage} className="rf-stage-in flex flex-col flex-1 min-h-0">
              {panelContent()}
            </div>
          </div>
        </div>
      </div>

      {/* Overlays & Modals */}
      <AnimatePresence>
        {activeRide?.status === 'completed' && <CompletedRideModal key="completed-modal" />}
        {showChat && <ChatDrawer key="chat-drawer" onClose={() => setShowChat(false)} />}
        {showSafety && (
          <SafetyModal
            key="safety-modal"
            onClose={() => setShowSafety(false)}
            onShareTrip={() => {
              setShowSafety(false);
              setShowShare(true);
            }}
          />
        )}
        {showShare && <ShareTripModal key="share-modal" onClose={() => setShowShare(false)} />}
        {showSplit && <SplitFareModal key="split-modal" onClose={() => setShowSplit(false)} />}
        {showCancel && <CancelRideModal key="cancel-modal" onClose={() => setShowCancel(false)} />}
      </AnimatePresence>
      <CallModal />
    </RiderLayout>
  );
}
