import React, { useState, useEffect } from 'react';
import WebcamStream from '../components/WebcamStream';
import Chat from './Chat';
import Quizzes from './Quizzes';

const LiveStudio = () => {
  const [mobileTab, setMobileTab] = useState('chat');
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [activeSession, setActiveSession] = useState(null); // null | 'quiz' | 'poll'
  const [moderatorMode, setModeratorMode] = useState(false);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  /* ── Mobile layout ── */
  if (isMobile) {
    return (
      <div className="studio-layout animate-fade-in">
        <div className="studio-left" style={{ position: 'relative' }}>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '20px', fontWeight: '600', marginBottom: '0.6rem', marginTop: '-10px', letterSpacing: '0.02em', textAlign: 'center' }}>
            Radiology Day 1 • Part B
          </p>
          <WebcamStream moderatorMode={moderatorMode} />
        </div>
        <div className="studio-right">
          <div className="tabs-header" style={{ flexShrink: 0 }}>
            <button className={`tab-btn ${mobileTab === 'chat' ? 'active' : ''}`} onClick={() => setMobileTab('chat')}>Chat</button>
            <button className={`tab-btn ${mobileTab === 'quizzes' ? 'active' : ''}`} onClick={() => setMobileTab('quizzes')}>Quiz</button>
          </div>
          <div className="tab-content">
            <div style={{ display: mobileTab === 'chat' ? 'flex' : 'none', flexDirection: 'column', height: '100%', backgroundColor: '#e2e8f0' }}>
              <Chat sessionActive={activeSession !== null} sessionType={activeSession} moderatorMode={moderatorMode} setModeratorMode={setModeratorMode} />
            </div>
            <div style={{ display: mobileTab === 'quizzes' ? 'flex' : 'none', flexDirection: 'column', height: '100%' }}>
              <Quizzes onSessionStart={() => setActiveSession('quiz')} onSessionEnd={() => setActiveSession(null)} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── Desktop layout: Chat | Quiz side-by-side ── */
  return (
    <div className="studio-layout animate-fade-in">

      {/* Left Pane — Webcam */}
      <div className="studio-left" style={{ position: 'relative' }}>
        <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '20px', fontWeight: '600', marginBottom: '0.6rem', marginTop: '-10px', letterSpacing: '0.02em', textAlign: 'center' }}>
          Radiology Day 1 • Part B
        </p>
        <WebcamStream moderatorMode={moderatorMode} />
      </div>

      {/* Right Pane — two columns */}
      <div className="studio-right" style={{ flexDirection: 'row' }}>

        {/* Chat column */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', borderRight: '3px solid var(--border-color)' }}>
          <div className="tabs-header">
            <button className="tab-btn" style={{ cursor: 'default', color: 'var(--text-primary)', borderBottomColor: 'transparent' }}>Chat</button>
          </div>
          <div className="tab-content" style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: '#e2e8f0' }}>
            <Chat sessionActive={activeSession !== null} sessionType={activeSession} moderatorMode={moderatorMode} setModeratorMode={setModeratorMode} />
          </div>
        </div>

        {/* Quiz column */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div className="tabs-header">
            <button className="tab-btn" style={{ cursor: 'default', color: 'var(--text-primary)', borderBottomColor: 'transparent' }}>Quiz</button>
          </div>
          <div className="tab-content" style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: '#e2e8f0' }}>
            <Quizzes onSessionStart={() => setActiveSession('quiz')} onSessionEnd={() => setActiveSession(null)} />
          </div>
        </div>

      </div>
    </div>
  );
};

export default LiveStudio;
