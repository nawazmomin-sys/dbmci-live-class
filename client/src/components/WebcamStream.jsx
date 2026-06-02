import React, { useState, useEffect } from 'react';

const NET_CONFIG = {
  good:    { label: 'Good',          color: '#16a34a', bg: 'rgba(22,163,74,0.15)',   dot: '#16a34a' },
  average: { label: 'Average',       color: '#d97706', bg: 'rgba(217,119,6,0.15)',   dot: '#d97706' },
  poor:    { label: 'Poor',          color: '#dc2626', bg: 'rgba(220,38,38,0.15)',   dot: '#dc2626' },
  offline: { label: 'No Connection', color: '#e2e8f0', bg: 'rgba(255,255,255,0.10)', dot: '#94a3b8' },
};

const WebcamStream = ({ moderatorMode = false }) => {
  const [focusMode, setFocusMode] = useState(false);
  const [networkQuality, setNetworkQuality] = useState('good');

  useEffect(() => {
    const getQuality = () => {
      if (!navigator.onLine) return 'offline';
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (!conn) return 'good';
      const { effectiveType, rtt, downlink } = conn;
      if (effectiveType === 'slow-2g' || rtt > 500 || downlink < 0.5) return 'poor';
      if (effectiveType === '2g' || effectiveType === '3g' || rtt > 100 || downlink < 1) return 'average';
      return 'good';
    };
    setNetworkQuality(getQuality());
    const handleChange = () => setNetworkQuality(getQuality());
    window.addEventListener('online', handleChange);
    window.addEventListener('offline', handleChange);
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    conn?.addEventListener('change', handleChange);
    return () => {
      window.removeEventListener('online', handleChange);
      window.removeEventListener('offline', handleChange);
      conn?.removeEventListener('change', handleChange);
    };
  }, []);

  const net = NET_CONFIG[networkQuality];

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>

      {/* Video container */}
      <div className="webcam-container">

        {/* Regular feed */}
        <video
          src="/dr-rajat.mp4"
          autoPlay loop muted playsInline
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: focusMode ? 0 : 1, transition: 'opacity 0.6s ease' }}
        />

        {/* Focus mode feed */}
        <video
          src="/focus-mode.mov"
          autoPlay loop muted playsInline
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: focusMode ? 1 : 0, transition: 'opacity 0.6s ease' }}
        />

        {/* LIVE badge */}
        <div className="webcam-overlay">
          <span className="live-badge">LIVE</span>
        </div>

      </div>

      {/* Bottom slot: Focus Mode button OR Faculty Network Status */}
      {moderatorMode ? (
        /* Network Status pill */
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: '500', color: 'rgba(255,255,255,0.6)' }}>Faculty Network Status:</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', backgroundColor: net.bg, padding: '4px 12px', borderRadius: '100px' }}>
            {networkQuality === 'offline' ? (
              /* No-network icon */
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="1" y1="1" x2="23" y2="23"/>
                <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/>
                <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/>
                <path d="M10.71 5.05A16 16 0 0 1 22.56 9"/>
                <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/>
                <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/>
                <circle cx="12" cy="20" r="1" fill="#94a3b8"/>
              </svg>
            ) : (
              <span style={{
                width: '7px', height: '7px', borderRadius: '50%',
                backgroundColor: net.dot, display: 'inline-block',
                animation: networkQuality === 'average' || networkQuality === 'poor' ? 'pulse 1.8s ease-in-out infinite' : 'none',
              }} />
            )}
            <span style={{ fontSize: '0.85rem', fontWeight: '700', color: net.color }}>{net.label}</span>
          </div>
        </div>
      ) : (
        /* Focus Mode toggle */
        <button
          onClick={() => setFocusMode(p => !p)}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            padding: '10px 24px',
            backgroundColor: focusMode ? '#ffffff' : 'rgba(255,255,255,0.12)',
            color: focusMode ? '#111111' : '#ffffff',
            border: focusMode ? 'none' : '1px solid rgba(255,255,255,0.2)',
            borderRadius: '100px',
            fontSize: '0.95rem', fontWeight: '700',
            backdropFilter: 'blur(6px)',
            transition: 'background-color 0.3s ease, color 0.3s ease',
            cursor: 'pointer', letterSpacing: '0.02em',
          }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path d="M1 5V2a1 1 0 0 1 1-1h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M17 5V2a1 1 0 0 0-1-1h-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M1 13v3a1 1 0 0 0 1 1h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M17 13v3a1 1 0 0 1-1 1h-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <circle cx="9" cy="7" r="2" stroke="currentColor" strokeWidth="1.5"/>
            <path d="M5.5 13.5a3.5 3.5 0 0 1 7 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
          {focusMode ? 'Exit Focus Mode' : 'Focus Mode'}
        </button>
      )}

    </div>
  );
};

export default WebcamStream;
