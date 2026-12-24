import React from 'react';

// Frontend-first demo mode: allows seamless preview of all rider pages
// without requiring a running backend server. Wire JWT verification here later.
const UserProtectWrapper = ({ children }) => {
  return <>{children}</>;
};

export default UserProtectWrapper;
