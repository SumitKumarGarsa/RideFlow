import React from 'react';
import { Route, Routes } from 'react-router-dom';
import Start from './pages/Start';
import UserLogin from './pages/UserLogin';
import UserSignup from './pages/UserSignup';
import Captainlogin from './pages/Captainlogin';
import CaptainSignup from './pages/CaptainSignup';
import Home from './pages/Home';
import UserProtectWrapper from './pages/UserProtectWrapper';
import UserLogout from './pages/UserLogout';
import CaptainHome from './pages/CaptainHome';
import CaptainProtectWrapper from './pages/CaptainProtectWrapper';
import CaptainLogout from './pages/CaptainLogout';
import Riding from './pages/Riding';
import CaptainRiding from './pages/CaptainRiding';
import ActivityPage from './pages/rider/ActivityPage';
import WalletPage from './pages/rider/WalletPage';
import SafetyPage from './pages/rider/SafetyPage';
import ProfilePage from './pages/rider/ProfilePage';
import 'remixicon/fonts/remixicon.css';

const App = () => {
  return (
    <Routes>
      {/* Rider Portal Routes */}
      <Route path='/' element={<Start />} />
      <Route path='/login' element={<UserLogin />} />
      <Route path='/signup' element={<UserSignup />} />
      <Route
        path='/home'
        element={
          <UserProtectWrapper>
            <Home />
          </UserProtectWrapper>
        }
      />
      <Route
        path='/riding'
        element={
          <UserProtectWrapper>
            <Riding />
          </UserProtectWrapper>
        }
      />
      <Route
        path='/activity'
        element={
          <UserProtectWrapper>
            <ActivityPage />
          </UserProtectWrapper>
        }
      />
      <Route
        path='/wallet'
        element={
          <UserProtectWrapper>
            <WalletPage />
          </UserProtectWrapper>
        }
      />
      <Route
        path='/safety'
        element={
          <UserProtectWrapper>
            <SafetyPage />
          </UserProtectWrapper>
        }
      />
      <Route
        path='/profile'
        element={
          <UserProtectWrapper>
            <ProfilePage />
          </UserProtectWrapper>
        }
      />
      <Route path='/user/logout' element={<UserLogout />} />

      {/* Existing Captain Routes (kept intact for later move to drivers/) */}
      <Route path='/captain-login' element={<Captainlogin />} />
      <Route path='/captain-signup' element={<CaptainSignup />} />
      <Route path='/captain-riding' element={<CaptainRiding />} />
      <Route
        path='/captain-home'
        element={
          <CaptainProtectWrapper>
            <CaptainHome />
          </CaptainProtectWrapper>
        }
      />
      <Route
        path='/captain/logout'
        element={
          <CaptainProtectWrapper>
            <CaptainLogout />
          </CaptainProtectWrapper>
        }
      />
    </Routes>
  );
};

export default App;
