import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Clock, ClipboardList, History } from 'lucide-react';
import socket, { DEMO_CLASS_ID } from '../lib/socket';

const OPTION_LABELS = ['Option A', 'Option B', 'Option C', 'Option D'];

const Quizzes = ({ onSessionStart, onSessionEnd }) => {
  const timerRef = useRef(null);
  const activeQuizRef = useRef(null);

  const [quizCount, setQuizCount] = useState(0);
  const [quizHistory, setQuizHistory] = useState([]);
  const [currentTab, setCurrentTab] = useState('active');
  const [showLastResults, setShowLastResults] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [correctAnswer, setCorrectAnswer] = useState(null);
  const [timerDuration, setTimerDuration] = useState(30);
  const [expandedQuizzes, setExpandedQuizzes] = useState(new Set());

  const toggleQuizExpand = (id) => {
    setExpandedQuizzes(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const formatTime = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  useEffect(() => {
    activeQuizRef.current = activeQuiz;
  }, [activeQuiz]);

  const handleEnd = useCallback(() => {
    const quiz = activeQuizRef.current;
    if (quiz) {
      setQuizHistory(prev => [...prev, quiz]);
      setActiveQuiz(null);
      activeQuizRef.current = null;
      setShowLastResults(true);
      onSessionEnd?.();
      // Notify students with the correct answer so they can see their result
      socket.emit('quiz_end', { classId: DEMO_CLASS_ID, correctAnswer: quiz.correctAnswer });
    }
  }, [onSessionEnd]);

  useEffect(() => {
    if (!activeQuiz) return;
    timerRef.current = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          timerRef.current = null;
          handleEnd();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [activeQuiz?.id, handleEnd]);

  const simulateVotes = () => {
    let votesAdded = 0;
    const interval = setInterval(() => {
      setActiveQuiz(prev => {
        if (!prev) { clearInterval(interval); return null; }
        const newOptions = prev.options.map((opt, i) => ({ ...opt }));
        newOptions[Math.floor(Math.random() * 4)].votes += 1;
        // Broadcast live vote counts to students
        socket.emit('quiz_vote_update', {
          classId: DEMO_CLASS_ID,
          quizId: prev.id,
          voteCounts: newOptions.map(o => o.votes),
        });
        return { ...prev, options: newOptions };
      });
      votesAdded++;
      if (votesAdded > 15) clearInterval(interval);
    }, 1000);
  };

  const handleCreate = () => {
    setShowLastResults(false);
    const nextCount = quizCount + 1;
    setQuizCount(nextCount);
    setSecondsLeft(timerDuration);
    const newQuiz = {
      id: `quiz_${nextCount}`,
      title: `Question ${nextCount}`,
      correctAnswer,
      options: OPTION_LABELS.map(text => ({ text, votes: 0 })),
    };
    setActiveQuiz(newQuiz);
    setCorrectAnswer(null);
    onSessionStart?.();
    setTimeout(simulateVotes, 2000);
    // Broadcast to students — include correctAnswer so result shows immediately after submit
    socket.emit('quiz_launch', {
      classId: DEMO_CLASS_ID,
      quiz: {
        id: newQuiz.id,
        title: newQuiz.title,
        options: OPTION_LABELS,
        timerDuration,
        correctAnswer,   // revealed in student UI only after they submit
      },
    });
  };

  // Shared option row renderer — used by both active and completed views
  const renderOptionRow = (opt, idx, totalVotes, isCorrect = false) => {
    const percentage = totalVotes === 0 ? 0 : Math.round((opt.votes / totalVotes) * 100);
    return (
      <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', backgroundColor: 'rgba(0,0,0,0.03)', borderRadius: '10px', padding: '0.45rem 0.75rem' }}>
        {/* Row 1: label left, percentage right */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {isCorrect && (
              <div style={{ width: '1.25rem', height: '1.25rem', borderRadius: '50%', backgroundColor: '#207C37', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                  <path d="M1 4L3.5 6.5L9 1" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            )}
            <span style={{ fontSize: '1rem', fontWeight: isCorrect ? '700' : '600', color: isCorrect ? '#207C37' : 'var(--text-primary)' }}>
              {opt.text}
            </span>
          </div>
          <span style={{ fontSize: '1rem', fontWeight: '700', color: isCorrect ? '#207C37' : 'var(--text-primary)' }}>
            {percentage}%
          </span>
        </div>

        {/* Row 2: full-width progress bar */}
        <div style={{ width: '100%', height: '0.375rem', backgroundColor: 'var(--bg-tertiary)', borderRadius: '6px', overflow: 'hidden' }}>
          <div style={{ width: `${percentage}%`, height: '100%', backgroundColor: isCorrect ? '#207C37' : 'var(--accent-primary)', transition: 'width 0.3s ease', borderRadius: '6px' }} />
        </div>

        {/* Row 3: user count */}
        <span style={{ fontSize: '0.85rem', color: isCorrect ? '#207C37' : 'var(--text-secondary)' }}>
          {opt.votes.toLocaleString()} {opt.votes === 1 ? 'user' : 'users'}
        </span>
      </div>
    );
  };

  // Active quiz: same row layout, no correct answer shown
  const renderResults = (quiz) => {
    const totalVotes = quiz.options.reduce((acc, o) => acc + o.votes, 0);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {quiz.options.map((opt, idx) => renderOptionRow(opt, idx, totalVotes, false))}
      </div>
    );
  };

  // Completed quiz: reference-style card with header badges + row bars + insight footer
  const renderCompletedCard = (quiz, isLatest = false) => {
    const totalVotes = quiz.options.reduce((acc, o) => acc + o.votes, 0);
    const correctPct = totalVotes > 0 ? Math.round(((quiz.options[quiz.correctAnswer]?.votes || 0) / totalVotes) * 100) : 0;

    let difficulty;
    if (correctPct > 75)       difficulty = 'Easy';
    else if (correctPct >= 40) difficulty = 'Medium';
    else                        difficulty = 'Hard';

    const diffColors = {
      Easy:   { color: '#166534', bg: '#dcfce7' },
      Medium: { color: '#92400e', bg: '#fef3c7' },
      Hard:   { color: '#991b1b', bg: '#fee2e2' },
    };

    return (
      <div className="glass-panel" style={{ marginBottom: '0.75rem', padding: '1rem' }}>
        {/* Header */}
        <div style={{ marginBottom: '0.75rem' }}>
          <h2 style={{ margin: '0 0 0.25rem 0', fontWeight: '400' }}>{isLatest ? `Results: ${quiz.title}` : quiz.title}</h2>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Difficulty level: <strong style={{ color: 'var(--text-primary)', fontWeight: '500' }}>{difficulty}</strong>
            <span style={{ margin: '0 0.5rem', opacity: 0.4 }}>|</span>
            Total respondents: <strong style={{ color: 'var(--text-primary)', fontWeight: '500' }}>{totalVotes}</strong>
          </p>
        </div>

        <div style={{ borderTop: '1px solid var(--border-color)', margin: '0.75rem 0' }} />

        {/* Option rows */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {quiz.options.map((opt, idx) => renderOptionRow(opt, idx, totalVotes, idx === quiz.correctAnswer))}
        </div>
      </div>
    );
  };

  return (
    <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', marginBottom: '0.75rem' }}>
        {[
          { key: 'active',  label: 'New Question', icon: <ClipboardList size={15} /> },
          { key: 'history', label: 'History',       icon: <History size={15} /> },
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
            {activeQuiz ? (
              <div className="glass-panel" style={{ marginBottom: '0.75rem', border: 'none', padding: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <h2 style={{ margin: 0 }}>{activeQuiz.title}</h2>
                  <div style={{ display: 'flex', alignItems: 'center', color: 'var(--text-secondary)', backgroundColor: 'rgba(0,0,0,0.10)', borderRadius: '100px', padding: '4px 10px' }}>
                    <Clock size={16} style={{ marginRight: '4px' }} />
                    <span>{formatTime(secondsLeft)}</span>
                  </div>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0 0 0.75rem 0' }}>
                  Total respondents: <strong style={{ color: 'var(--text-primary)' }}>{activeQuiz.options.reduce((a, o) => a + o.votes, 0)}</strong>
                </p>
                <div style={{ borderTop: '1px solid var(--border-color)', marginBottom: '0.75rem' }} />
                {renderResults(activeQuiz)}
                <button onClick={handleEnd} className="btn-danger" style={{ width: '100%', height: '3rem', marginTop: '0.6rem' }}>
                  End
                </button>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '0.4rem', lineHeight: '1.4', textAlign: 'center' }}>
                  Note: The question will automatically end after {timerDuration < 60 ? `${timerDuration} seconds` : `${timerDuration / 60} minute${timerDuration > 60 ? 's' : ''}`}. To end it earlier, use the end button.
                </p>
              </div>
            ) : showLastResults && quizHistory.length > 0 ? (
              <>
                {renderCompletedCard(quizHistory[quizHistory.length - 1], true)}
                <button onClick={() => setShowLastResults(false)} className="btn-primary" style={{ width: '100%', height: '3rem' }}>
                  Launch new question
                </button>
              </>
            ) : (
              <div className="glass-panel" style={{ border: 'none', padding: '1rem' }}>
                <h2 style={{ margin: 0, marginBottom: '0.75rem', fontWeight: '400' }}>Question {quizCount + 1}</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '0.6rem' }}>
                  {OPTION_LABELS.map((label, idx) => {
                    const selected = correctAnswer === idx;
                    return (
                      <div
                        key={idx}
                        onClick={() => setCorrectAnswer(idx)}
                        style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                          minHeight: '3rem', padding: '0.4rem 0.875rem', borderRadius: '10px', cursor: 'pointer',
                          border: `2px solid ${selected ? 'var(--accent-primary)' : 'transparent'}`,
                          backgroundColor: selected ? 'rgba(86,169,232,0.06)' : 'rgba(0,0,0,0.03)',
                          boxShadow: 'none', transition: 'all 0.15s ease',
                          color: selected ? 'var(--text-primary)' : 'var(--text-secondary)',
                          fontWeight: selected ? '600' : 'normal',
                        }}
                      >
                        <span style={{ flex: 1, fontSize: '1rem', fontWeight: selected ? '600' : 'normal' }}>{label}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          {/* Custom radio */}
                          <div style={{
                            width: '1.375rem', height: '1.375rem', borderRadius: '50%', flexShrink: 0,
                            border: `2.5px solid ${selected ? 'var(--accent-primary)' : '#cbd5e1'}`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            transition: 'border-color 0.15s',
                          }}>
                            {selected && (
                              <div style={{ width: '0.6875rem', height: '0.6875rem', borderRadius: '50%', backgroundColor: 'var(--accent-primary)' }} />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {/* Timer picker */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem' }}>
                  <span style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-secondary)', flexShrink: 0 }}>Timer:</span>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {[{ label: '30s', value: 30 }, { label: '1 min', value: 60 }, { label: '2 min', value: 120 }].map(({ label, value }) => {
                      const active = timerDuration === value;
                      return (
                        <button
                          key={value}
                          onClick={() => setTimerDuration(value)}
                          style={{
                            padding: '5px 14px', borderRadius: '100px', fontSize: '0.85rem', fontWeight: '600',
                            backgroundColor: active ? 'var(--accent-primary)' : 'rgba(0,0,0,0.05)',
                            color: active ? '#ffffff' : 'var(--text-secondary)',
                            border: active ? 'none' : '1px solid transparent',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  onClick={handleCreate}
                  className="btn-primary"
                  disabled={correctAnswer === null}
                  style={{ width: '100%', height: '3rem', opacity: correctAnswer === null ? 0.5 : 1, cursor: correctAnswer === null ? 'not-allowed' : 'pointer', marginTop: '0.6rem' }}
                >
                  Launch
                </button>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', textAlign: 'center', marginTop: '0.4rem' }}>
                  {correctAnswer !== null ? `${OPTION_LABELS[correctAnswer]} selected as correct answer` : 'Select a correct option to launch'}
                </p>
              </div>
            )}
          </>
        ) : (
          <div>
            {quizHistory.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginTop: '2rem' }}>No quizzes have been ended yet.</p>
            ) : (() => {
              // ── Summary metrics ──────────────────────────────────
              const totalQuestions   = quizHistory.length;
              const totalVotesAll    = quizHistory.reduce((s, q) => s + q.options.reduce((a, o) => a + o.votes, 0), 0);
              const avgVotesPerQ     = totalQuestions > 0 ? Math.round(totalVotesAll / totalQuestions) : 0;
              const totalCorrect     = quizHistory.reduce((s, q) => s + (q.options[q.correctAnswer]?.votes || 0), 0);
              const overallAccuracy  = totalVotesAll > 0 ? Math.round((totalCorrect / totalVotesAll) * 100) : 0;
              const ASSUMED_CLASS    = 20;
              const participationRate = Math.min(Math.round((avgVotesPerQ / ASSUMED_CLASS) * 100), 100);

              const summaryMetrics = [
                { label: 'Total Questions Asked', value: totalQuestions },
                { label: 'Overall Accuracy',      value: `${overallAccuracy}%` },
              ];

              const diffColors = {
                Easy:   { color: '#166534', bg: '#dcfce7' },
                Medium: { color: '#92400e', bg: '#fef3c7' },
                Hard:   { color: '#991b1b', bg: '#fee2e2' },
              };

              return (
                <>
                  {/* ── Quiz Summary label ── */}
                  <h3 style={{ marginBottom: '0.75rem' }}>Quiz Summary</h3>

                  {/* ── 2 × 2 metric grid ── */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.5rem' }}>
                    {summaryMetrics.map(({ label, value }) => (
                      <div key={label} className="glass-panel" style={{ padding: '1rem' }}>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.4rem', margin: '0 0 0.4rem 0' }}>{label}</p>
                        <p style={{ fontSize: '1.4rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>{value}</p>
                      </div>
                    ))}
                  </div>

                  {/* ── Divider ── */}
                  <div style={{ borderTop: '1px solid var(--border-color)', marginBottom: '1.25rem' }} />

                  {/* ── Accordion quiz list ── */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {[...quizHistory].reverse().map((quiz) => {
                      const isExpanded = expandedQuizzes.has(quiz.id);
                      const totalVotes = quiz.options.reduce((acc, o) => acc + o.votes, 0);
                      const correctPct = totalVotes > 0
                        ? Math.round(((quiz.options[quiz.correctAnswer]?.votes || 0) / totalVotes) * 100)
                        : 0;
                      const difficulty = correctPct > 75 ? 'Easy' : correctPct >= 40 ? 'Medium' : 'Hard';

                      return (
                        <div key={quiz.id} className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
                          {/* Header / toggle */}
                          <button
                            onClick={() => toggleQuizExpand(quiz.id)}
                            style={{
                              width: '100%', display: 'flex', alignItems: 'center',
                              justifyContent: 'space-between', padding: isExpanded ? '1rem 1.25rem 0' : '1rem 1.25rem',
                              backgroundColor: 'transparent', cursor: 'pointer',
                              borderBottom: 'none',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ fontWeight: '400', fontSize: '1rem', color: 'var(--text-primary)' }}>{quiz.title}</span>
                              {!isExpanded && (
                                <>
                                  <span style={{ opacity: 0.3, fontSize: '0.9rem' }}>|</span>
                                  <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                                    {totalVotes} {totalVotes === 1 ? 'respondent' : 'respondents'}
                                  </span>
                                </>
                              )}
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
                            <div style={{ padding: '14px 1.25rem 1.25rem' }}>
                              <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                                Difficulty level: <strong style={{ color: 'var(--text-primary)', fontWeight: '500' }}>{difficulty}</strong>
                                <span style={{ margin: '0 0.5rem', opacity: 0.4 }}>|</span>
                                Total respondents: <strong style={{ color: 'var(--text-primary)', fontWeight: '500' }}>{totalVotes}</strong>
                              </p>
                              <div style={{ borderTop: '1px solid var(--border-color)', marginBottom: '0.75rem' }} />
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                {quiz.options.map((opt, idx) => renderOptionRow(opt, idx, totalVotes, idx === quiz.correctAnswer))}
                              </div>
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

export default Quizzes;
