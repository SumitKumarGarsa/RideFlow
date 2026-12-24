import React from 'react';
import { Navigate } from 'react-router-dom';
import { useRiderStore } from '../context/RiderStoreContext';

const UserProtectWrapper = ({ children }) => {
  const { rider, authReady } = useRiderStore();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink-muted)] text-sm font-medium">
        Loading RideFlow…
      </div>
    );
  }

  if (!rider) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

export default UserProtectWrapper;
