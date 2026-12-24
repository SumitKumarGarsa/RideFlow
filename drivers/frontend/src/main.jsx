import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import App from './App.jsx';
import { CaptainStoreProvider } from './context/CaptainStoreContext.jsx';

createRoot(document.getElementById('root')).render(
  <CaptainStoreProvider>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App />
    </BrowserRouter>
  </CaptainStoreProvider>
);
