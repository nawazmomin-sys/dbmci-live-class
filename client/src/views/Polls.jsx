import React, { useContext, useState, useEffect, useRef, useCallback } from 'react';
import { ClassContext } from '../context/ClassContext';
import { Clock, BarChart2, History } from 'lucide-react';

const Polls = ({ onSessionStart, onSessionEnd }) => {
  const timerRef = useRef(null);
  const activePollRef = useRef(null);

    useEffect(() => {
    const storedPoll = localStorage.getItem('activePoll');
    const storedSeconds = localStorage.getItem('secondsLeft');
    const storedStart = localStorage.getItem('pollStart');
    if (storedPoll && storedStart) {
      try {
        setActivePoll(JSON.parse(storedPoll));
        setStartTimestamp(parseInt(storedStart, 10));
        const elapsed = Math.floor((Date.now() - parseInt(storedStart, 10)) / 1000);
        const remaining = Math.max(30 - elapsed, 0);
        setSecondsLeft(remaining);
        if (remaining <= 0) {
          handleEnd();
        }
      } catch (e) {
        console.error('Failed to parse stored poll', e);
        localStorage.removeItem('activePoll');
        localStorage.removeItem('secondsLeft');
        localStorage.removeItem('pollStart');
      }
    }
  }, []);

  const [pollCount, setPollCount] = useState(0);
  const [pollHistory, setPollHistory] = useState([]);
  const [currentTab, setCurrentTab] = useState('active');
  const [showLastResults, setShowLastResults] = useState(false);
  const [pollType, setPollType] = useState(null); // null = selection screen, 'abcd' | 'tf'
  const [startTimestamp, setStartTimestamp] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [activePoll, setActivePoll] = useState(null);
  const [expandedPolls, setExpandedPolls] = useState(new Set());
  const formatTime = (sec) => `${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;

  const togglePollExpand = (id) => {
    setExpandedPolls(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreate = (type) => {
    setShowLastResults(false);
    setPollType(type);
    const nextCount = pollCount + 1;
    setPollCount(nextCount);
    setSecondsLeft(30);
    const now = Date.now();
    setStartTimestamp(now);
    const options = type === 'tf'
      ? [{ text: 'True', votes: 0 }, { text: 'False', votes: 0 }]
      : [
          { text: 'Option A', votes: 0 },
          { text: 'Option B', votes: 0 },
          { text: 'Option C', votes: 0 },
          { text: 'Option D', votes: 0 },
        ];
    const newPoll = { id: `poll_${nextCount}`, title: `Poll ${nextCount}`, options };
    setActivePoll(newPoll);
    localStorage.setItem('activePoll', JSON.stringify(newPoll));
    localStorage.setItem('secondsLeft', '30');
    localStorage.setItem('pollStart', now.toString());
    onSessionStart?.();
    setTimeout(() => simulateVotes(options.length), 2000);
  };

  const simulateVotes = (numOptions) => {
    let votesAdded = 0;
    const interval = setInterval(() => {
      setActivePoll(prev => {
        if (!prev) {
          clearInterval(interval);
          return null;
        }
        const newOptions = [...prev.options];
        const randomOpt = Math.floor(Math.random() * numOptions);
        newOptions[randomOpt].votes += 1;
        return { ...prev, options: newOptions };
      });
      votesAdded++;
      if (votesAdded > 15) clearInterval(interval);
    }, 1000);
  };

    const handleEnd = useCallback(() => {
    const poll = activePollRef.current;
    if (poll) {
      setPollHistory(prev => [...prev, poll]);
      setActivePoll(null);
      activePollRef.current = null;
      setShowLastResults(true);
      localStorage.removeItem('activePoll');
      localStorage.removeItem('secondsLeft');
      localStorage.removeItem('pollStart');
      setStartTimestamp(null);
      onSessionEnd?.();
    }
  }, [onSessionEnd]);

  

  // Keep ref in sync so handleEnd always sees the latest votes
  useEffect(() => {
    activePollRef.current = activePoll;
  }, [activePoll]);

  // Countdown timer — depends only on poll ID so votes don't restart the clock
  useEffect(() => {
    if (!activePoll) return;
    timerRef.current = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          timerRef.current = null;
          handleEnd();
          return 0;
        }
        const newVal = prev - 1;
        localStorage.setItem('secondsLeft', newVal.toString());
        return newVal;
      });
    }, 1000);
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [activePoll?.id, handleEnd]);

const renderResults = (poll) => {
    const totalVotes = poll.options.reduce((acc, o) => acc + o.votes, 0);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {poll.options.map((opt, idx) => {
          const percentage = totalVotes === 0 ? 0 : Math.round((opt.votes / totalVotes) * 100);
          return (
            <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', height: '56px', backgroundColor: 'rgba(0,0,0,0.03)', borderRadius: '10px', padding: '0 1rem' }}>
              <div style={{ width: '130px', flexShrink: 0, overflow: 'hidden' }}>
                <span style={{ fontSize: '1rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
                  {opt.text}
                </span>
              </div>
              <div style={{ flex: 1, height: '10px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '6px', overflow: 'hidden' }}>
                <div style={{ width: `${percentage}%`, height: '100%', backgroundColor: 'var(--accent-primary)', transition: 'width 0.3s ease', borderRadius: '6px' }} />
              </div>
              <span style={{ width: '95px', flexShrink: 0, fontSize: '1rem', color: 'var(--text-secondary)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                {opt.votes} {opt.votes === 1 ? 'vote' : 'votes'} · {percentage}%
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      
      {/* Poll Sub-Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', marginBottom: '1.5rem' }}>
        {[
          { key: 'active',  label: 'New Poll',    icon: <BarChart2 size={15} /> },
          { key: 'history', label: 'History',      icon: <History size={15} /> },
        ].map(({ key, label, icon }) => {
          const active = currentTab === key;
          return (
            <button
              key={key}
              onClick={() => setCurrentTab(key)}
              style={{
                flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                padding: '0.65rem 1rem', marginBottom: '-1px',
                fontWeight: '600', fontSize: '0.9rem',
                color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                borderBottom: `2px solid ${active ? 'var(--accent-primary)' : 'transparent'}`,
                backgroundColor: 'transparent',
                transition: 'color 0.2s',
              }}
            >
              {icon}{label}
            </button>
          );
        })}
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {currentTab === 'active' ? (
          <> 
            {activePoll ? (
              <div className="glass-panel" style={{ marginBottom: '1rem', border: 'none' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                  <h2 style={{ margin: 0 }}>{activePoll.title}</h2>
                  <div style={{ display: 'flex', alignItems: 'center', color: 'var(--text-secondary)', backgroundColor: 'rgba(0,0,0,0.10)', borderRadius: '100px', padding: '4px 10px' }}>
                    <Clock size={16} style={{ marginRight: '4px' }} />
                    <span>{formatTime(secondsLeft)}</span>
                  </div>
                </div>
                {renderResults(activePoll)}
                <button onClick={handleEnd} className="btn-danger" style={{ width: '100%', height: '56px', marginTop: '1rem' }}>End</button>
                <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginTop: '0.75rem', lineHeight: '1.5', textAlign: 'center' }}>
                  Note: The poll will automatically end after 30 seconds. To end it earlier, use the end poll button.
                </p>
              </div>
            ) : (showLastResults && pollHistory.length > 0) ? (
              <>
                <div className="glass-panel" style={{ marginBottom: '1rem', border: 'none' }}>
                  <div style={{ marginBottom: '1.25rem' }}>
                    <h2 style={{ margin: 0 }}>Results: {pollHistory[pollHistory.length - 1].title}</h2>
                  </div>
                  {renderResults(pollHistory[pollHistory.length - 1])}
                </div>
                <button onClick={() => { setShowLastResults(false); setPollType(null); }} className="btn-primary" style={{ width: '100%', height: '56px' }}>
                  Launch new poll
                </button>
              </>
            ) : (
              /* Poll type selection screen */
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '0.5rem' }}>
                  <h2 style={{ marginBottom: 0 }}>Select Poll Type</h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '16px' }}>Choose the format to launch Poll {pollCount + 1}</p>
                </div>

                <div className="glass-panel">
                  <h3 style={{ marginBottom: '0.5rem' }}>4 Options (A – D)</h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>Standard multiple choice poll with options A, B, C and D.</p>
                  <button onClick={() => handleCreate('abcd')} className="btn-primary" style={{ width: '100%', height: '48px' }}>Launch</button>
                </div>

                <div className="glass-panel">
                  <h3 style={{ marginBottom: '0.5rem' }}>True or False</h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>Simple two-option poll — True or False.</p>
                  <button onClick={() => handleCreate('tf')} className="btn-primary" style={{ width: '100%', height: '48px' }}>Launch</button>
                </div>
              </div>
            )}
          </>
        ) : (
          /* History Tab */
          <div>
            {pollHistory.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginTop: '2rem' }}>No polls have been ended yet.</p>
            ) : (() => {
              // ── Summary metrics ──────────────────────────────────
              const totalPolls      = pollHistory.length;
              const totalVotesAll   = pollHistory.reduce((s, p) => s + p.options.reduce((a, o) => a + o.votes, 0), 0);
              const avgVotesPerPoll = totalPolls > 0 ? Math.round(totalVotesAll / totalPolls) : 0;
              const ASSUMED_CLASS   = 20;
              const participationRate = Math.min(Math.round((avgVotesPerPoll / ASSUMED_CLASS) * 100), 100);

              const summaryMetrics = [
                { label: 'Total Polls Launched',          value: totalPolls },
                { label: 'Overall Participation Rate',    value: `${participationRate}%` },
              ];

              return (
                <>
                  {/* ── Poll Summary label ── */}
                  <h3 style={{ marginBottom: '0.75rem' }}>Poll Summary</h3>

                  {/* ── 2 × 2 metric grid ── */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.5rem' }}>
                    {summaryMetrics.map(({ label, value }) => (
                      <div key={label} className="glass-panel" style={{ padding: '1rem' }}>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0 0 0.4rem 0' }}>{label}</p>
                        <p style={{ fontSize: '1.4rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>{value}</p>
                      </div>
                    ))}
                  </div>

                  {/* ── Divider ── */}
                  <div style={{ borderTop: '1px solid var(--border-color)', marginBottom: '1.25rem' }} />

                  {/* ── Accordion poll list ── */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {[...pollHistory].reverse().map((poll) => {
                      const isExpanded = expandedPolls.has(poll.id);
                      const totalVotes = poll.options.reduce((acc, o) => acc + o.votes, 0);

                      return (
                        <div key={poll.id} className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
                          {/* Header / toggle */}
                          <button
                            onClick={() => togglePollExpand(poll.id)}
                            style={{
                              width: '100%', display: 'flex', alignItems: 'center',
                              justifyContent: 'space-between', padding: '1rem 1.25rem',
                              backgroundColor: 'transparent', cursor: 'pointer',
                              borderBottom: isExpanded ? '1px solid var(--border-color)' : 'none',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                              <span style={{ fontWeight: '600', fontSize: '1rem', color: 'var(--text-primary)' }}>{poll.title}</span>
                              <span style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-tertiary)', padding: '3px 12px', borderRadius: '100px' }}>
                                {totalVotes} {totalVotes === 1 ? 'response' : 'responses'}
                              </span>
                            </div>
                            {/* Chevron */}
                            <svg
                              width="16" height="16" viewBox="0 0 16 16" fill="none"
                              style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }}
                            >
                              <path d="M4 6l4 4 4-4" stroke="var(--text-secondary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </button>

                          {/* Expanded body */}
                          {isExpanded && (
                            <div style={{ padding: '1.25rem' }}>
                              {renderResults(poll)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
};

export default Polls;
