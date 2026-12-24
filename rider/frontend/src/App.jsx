import React, { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import Start from './pages/Start';
import UserLogin from './pages/UserLogin';
import UserSignup from './pages/UserSignup';
import Home from './pages/Home';
import UserProtectWrapper from './pages/UserProtectWrapper';
import UserLogout from './pages/UserLogout';
import Riding from './pages/Riding';
import ActivityPage from './pages/rider/ActivityPage';
import WalletPage from './pages/rider/WalletPage';
import SafetyPage from './pages/rider/SafetyPage';
import ProfilePage from './pages/rider/ProfilePage';
import { DRIVER_APP_URL } from './services/api';
import 'remixicon/fonts/remixicon.css';

function RedirectToDrivers() {
  useEffect(() => {
    window.location.replace(DRIVER_APP_URL);
  }, []);
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink-muted)] text-sm font-medium">
      Redirecting to RideFlow Captain Portal…
    </div>
  );
}

const App = () => {
  return (
    <Routes>
      {/* Rider Portal Routes */}
      <Route path='/' element={<Start />} />
      <Route path='/login' element={<UserLogin />} />
      <Route path='/signup' element={<UserSignup />} />
      <Route path='/home' element={<UserProtectWrapper><Home /></UserProtectWrapper>} />
      <Route path='/riding' element={<UserProtectWrapper><Riding /></UserProtectWrapper>} />
      <Route path='/activity' element={<UserProtectWrapper><ActivityPage /></UserProtectWrapper>} />
      <Route path='/wallet' element={<UserProtectWrapper><WalletPage /></UserProtectWrapper>} />
      <Route path='/safety' element={<UserProtectWrapper><SafetyPage /></UserProtectWrapper>} />
      <Route path='/profile' element={<UserProtectWrapper><ProfilePage /></UserProtectWrapper>} />
      <Route path='/user/logout' element={<UserLogout />} />

      {/* Captain routes redirect cleanly to dedicated Driver Portal */}
      <Route path='/captain-login' element={<RedirectToDrivers />} />
      <Route path='/captain-signup' element={<RedirectToDrivers />} />
      <Route path='/captain-home' element={<RedirectToDrivers />} />
      <Route path='/captain-riding' element={<RedirectToDrivers />} />
      <Route path='/captain/logout' element={<RedirectToDrivers />} />
    </Routes>
  );
};

export default App;
