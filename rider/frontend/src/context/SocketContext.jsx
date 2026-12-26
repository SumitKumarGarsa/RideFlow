import React, { createContext, useMemo, useEffect } from 'react';
import { io } from 'socket.io-client';

// eslint-disable-next-line react-refresh/only-export-components
export const SocketContext = createContext({ socket: null });

const SocketProvider = ({ children }) => {
    // Only connect eagerly when user visits legacy captain routes (avoid spamming localhost:4000 offline)
    const socket = useMemo(() => {
        const isCaptainPath = window.location.pathname.startsWith('/captain');
        if (!isCaptainPath) return null;
        return io(`${import.meta.env.VITE_BASE_URL || 'http://localhost:4000'}`, {
            autoConnect: true,
            reconnectionAttempts: 3,
        });
    }, []);

    useEffect(() => {
        if (!socket) return undefined;
        const onConnect = () => console.log('Connected to server');
        const onDisconnect = () => console.log('Disconnected from server');
        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        return () => {
            socket.off('connect', onConnect);
            socket.off('disconnect', onDisconnect);
        };
    }, [socket]);

    return (
        <SocketContext.Provider value={{ socket }}>
            {children}
        </SocketContext.Provider>
    );
};

export default SocketProvider;
