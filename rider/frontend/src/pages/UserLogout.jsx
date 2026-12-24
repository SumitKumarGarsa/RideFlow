import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRiderStore } from '../context/RiderStoreContext';

export default function UserLogout() {
  const navigate = useNavigate();
  const { logoutRider, toast } = useRiderStore();

  useEffect(() => {
    logoutRider().finally(() => {
      toast('Signed out cleanly', 'neutral');
      navigate('/login', { replace: true });
    });
  }, [logoutRider, navigate, toast]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink-muted)] text-sm font-medium">
      Signing out…
    </div>
  );
}
