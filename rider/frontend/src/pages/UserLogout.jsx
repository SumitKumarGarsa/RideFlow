import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRiderStore } from '../context/RiderStoreContext';
import { riderApi, getStoredRiderToken, setStoredRiderToken } from '../services/api';

export default function UserLogout() {
  const navigate = useNavigate();
  const { setActiveRide, setBookingStage, toast } = useRiderStore();

  useEffect(() => {
    const token = getStoredRiderToken();
    if (token) {
      riderApi.logout().catch(() => {});
    }
    setStoredRiderToken(null);
    localStorage.removeItem('rideflow_rider_session');
    localStorage.removeItem('rideflow_active_ride');
    setActiveRide(null);
    setBookingStage('search');
    toast('Signed out cleanly', 'neutral');
    navigate('/login', { replace: true });
  }, [navigate, setActiveRide, setBookingStage, toast]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink-muted)] text-sm font-medium">
      Signing out…
    </div>
  );
}
