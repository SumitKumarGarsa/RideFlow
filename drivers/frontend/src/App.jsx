import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useCaptainStore } from './context/CaptainStoreContext';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import HomePage from './pages/HomePage';
import EarningsPage from './pages/EarningsPage';
import TripsPage from './pages/TripsPage';
import VehiclePage from './pages/VehiclePage';

function Protected({ children }) {
  const { captain, authReady } = useCaptainStore();
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink-muted)] text-sm font-medium">
        Loading Sarathi Portal…
      </div>
    );
  }
  if (!captain) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/" element={<Navigate to="/home" replace />} />
      <Route path="/home" element={<Protected><HomePage /></Protected>} />
      <Route path="/earnings" element={<Protected><EarningsPage /></Protected>} />
      <Route path="/trips" element={<Protected><TripsPage /></Protected>} />
      <Route path="/vehicle" element={<Protected><VehiclePage /></Protected>} />
      <Route path="/profile" element={<Protected><VehiclePage /></Protected>} />
      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
  );
}
