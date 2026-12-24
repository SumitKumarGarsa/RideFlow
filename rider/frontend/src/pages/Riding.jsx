import React from 'react';
import { Navigate } from 'react-router-dom';

// Unified active-ride experience now lives persistently inside /home
export default function Riding() {
  return <Navigate to="/home" replace />;
}
