import React, { useState, useEffect, useRef } from 'react';
import { Send, CheckCircle, XCircle, Clock } from 'lucide-react';
import socket, { DEMO_CLASS_ID } from '../lib/socket';

const OPTION_LABELS = ['Option A', 'Option B', 'Option C', 'Option D'];
const FACULTY = 'Admin (Faculty)';

const URL_REGEX = /(https?:\/\/[^\s]+)/g;

/* Download a base64 data-URL file — Blob approach works for PDFs in all browsers */
const downloadMedia = (dataUrl, name) => {
  try {
    const [meta, b64] = dataUrl.split(',');
    const mime = meta.match(/:(.*?);/)[1];
    const bytes = atob(b64);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    const blob = new Blob([arr], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    console.error('Download failed', e);
  }
};

/* Renders an image or PDF attachment from a base64 media object */
const MediaAttachment = ({ media }) => {
  if (!media?.data) return null;
  const isImage = media.type.startsWith('image/');

  if (isImage) {
    return (
      <div style={{ marginTop: '0.4rem' }}>
        <img
          src={media.data}
          alt={media.name}
          style={{ maxWidth: '100%', maxHeight: '220px', borderRadius: '8px', display: 'block' }}
        />
        <button
          onClick={() => downloadMedia(media.data, media.name)}
          style={{ marginTop: '4px', padding: '2px', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          <span style={{ fontSize: '0.78rem', fontWeight: '600' }}>Download</span>
        </button>
      </div>
    );
  }

  // PDF / other file
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '0.625rem', marginTop: '0.4rem',
      backgroundColor: 'rgba(0,0,0,0.04)', borderRadius: '10px', padding: '0.6rem 0.75rem',
    }}>
      {/* PDF badge */}
      <div style={{
        width: '40px', height: '44px', borderRadius: '6px', flexShrink: 0,
        backgroundColor: '#9B2335',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <span style={{ fontSize: '0.6rem', fontWeight: '800', color: '#fff', letterSpacing: '0.5px' }}>PDF</span>
      </div>

      {/* Filename — 2 lines max then clip */}
      <span style={{
        flex: 1, fontSize: '0.82rem', fontWeight: '500', color: '#1e293b',
        lineHeight: 1.4, minWidth: 0,
        display: '-webkit-box', WebkitLineClamp: 2,
        WebkitBoxOrient: 'vertical', overflow: 'hidden',
      }}>
        {media.name}
      </span>

      {/* Download icon */}
      <button
        onClick={() => downloadMedia(media.data, media.name)}
        style={{ flexShrink: 0, padding: '4px', color: 'var(--accent-primary)' }}
        title="Download"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
          <polyline points="7 10 12 15 17 10"/>
          <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
      </button>
    </div>
  );
};

/* Renders text with clickable links for faculty, plain text for students */
const MessageContent = ({ content, isFromFaculty, textColor }) => {
  if (!isFromFaculty || !content.match(URL_REGEX)) {
    return <span style={{ color: textColor }}>{content}</span>;
  }
  const parts = content.split(URL_REGEX);
  return (
    <span style={{ color: textColor }}>
      {parts.map((part, i) =>
        URL_REGEX.test(part) ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--accent-primary)', textDecoration: 'underline', wordBreak: 'break-all' }}
          >
            {part}
          </a>
        ) : part
      )}
    </span>
  );
};

/* ─────────────────────────────────────────
   Quiz Card
   State 1 — answering: plain options + timer
   State 2 — submitted: result banner + progress bars
───────────────────────────────────────── */
const QuizCard = ({ quiz, onClose }) => {
  const [selected, setSelected]       = useState(null);
  const [submitted, setSubmitted]     = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(quiz.timerDuration || 30);
  const [expired, setExpired]         = useState(false);
  const [voteCounts, setVoteCounts]   = useState([0, 0, 0, 0]);
  const [canClose, setCanClose]       = useState(false); // true when timer ends OR admin hits End

  // correctAnswer is sent at launch time — only revealed in UI after submit
  const correctAnswer = quiz.correctAnswer ?? null;
  const options       = quiz.options || OPTION_LABELS;
  const totalVotes    = voteCounts.reduce((a, b) => a + b, 0);
  const isCorrect     = submitted && correctAnswer !== null && selected === correctAnswer;

  const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  /* ── Timer ── */
  useEffect(() => {
    if (submitted) return;
    const t = setInterval(() => {
      setSecondsLeft(s => {
        if (s <= 1) {
          clearInterval(t);
          setExpired(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [submitted]);

  /* ── Auto-submit + unlock close when timer expires ── */
  useEffect(() => {
    if (expired) {
      if (!submitted) setSubmitted(true);
      setCanClose(true);
    }
  }, [expired, submitted]);

  /* ── Live vote updates from server ── */
  useEffect(() => {
    const onVoteUpdate = ({ quizId, voteCounts: counts }) => {
      if (quizId === quiz.id) setVoteCounts(counts);
    };
    const onQuizEnded = () => {
      setExpired(true);
      setCanClose(true);
      setSubmitted(s => { if (!s) return true; return s; });
    };
    socket.on('quiz_vote_update', onVoteUpdate);
    socket.on('quiz_ended', onQuizEnded);
    return () => {
      socket.off('quiz_vote_update', onVoteUpdate);
      socket.off('quiz_ended', onQuizEnded);
    };
  }, [quiz.id]);

  const handleSubmit = () => {
    if (selected === null || submitted) return;
    setSubmitted(true);
  };

  /* ── STATE 1: Answering ── */
  if (!submitted) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflowY: 'auto', padding: '1rem', gap: '0.875rem' }}>

        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <p style={{ fontSize: '0.68rem', fontWeight: '700', letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--accent-primary)', margin: '0 0 0.2rem' }}>
              Quiz
            </p>
            <h2 style={{ margin: 0, fontWeight: '500', fontSize: '1.05rem', lineHeight: 1.4 }}>{quiz.title}</h2>
          </div>
          <div style={{
            display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0,
            backgroundColor: secondsLeft <= 10 ? 'rgba(239,68,68,0.1)' : 'rgba(0,0,0,0.07)',
            color: secondsLeft <= 10 ? 'var(--danger)' : 'var(--text-secondary)',
            borderRadius: '100px', padding: '4px 10px', transition: 'all 0.3s',
          }}>
            <Clock size={13} />
            <span style={{ fontSize: '0.85rem', fontWeight: '700', fontVariantNumeric: 'tabular-nums' }}>
              {expired ? '0:00' : formatTime(secondsLeft)}
            </span>
          </div>
        </div>

        <div style={{ height: '1px', backgroundColor: 'var(--border-color)' }} />

        {/* Plain option buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
          {options.map((opt, idx) => {
            const label    = typeof opt === 'string' ? opt : opt.text;
            const isSelected = selected === idx;
            return (
              <button
                key={idx}
                onClick={() => !expired && setSelected(idx)}
                style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '0.875rem 1rem', borderRadius: '10px', width: '100%', textAlign: 'left',
                  border: `2px solid ${isSelected ? 'var(--accent-primary)' : 'transparent'}`,
                  backgroundColor: isSelected ? 'rgba(86,169,232,0.08)' : 'rgba(0,0,0,0.03)',
                  cursor: expired ? 'default' : 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <span style={{ fontSize: '0.95rem', fontWeight: isSelected ? '600' : '500', color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                  {label}
                </span>
                <div style={{
                  width: '1.2rem', height: '1.2rem', borderRadius: '50%', flexShrink: 0,
                  border: `2.5px solid ${isSelected ? 'var(--accent-primary)' : '#cbd5e1'}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {isSelected && <div style={{ width: '0.6rem', height: '0.6rem', borderRadius: '50%', backgroundColor: 'var(--accent-primary)' }} />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Submit */}
        <button
          onClick={handleSubmit}
          className="btn-primary"
          disabled={selected === null}
          style={{ width: '100%', height: '3rem', marginTop: 'auto', opacity: selected === null ? 0.5 : 1, cursor: selected === null ? 'not-allowed' : 'pointer' }}
        >
          Submit Answer
        </button>
      </div>
    );
  }

  /* ── STATE 2: Result + progress bars ── */
  const answered = selected !== null;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflowY: 'auto', padding: '1rem', gap: '0.875rem' }}>


      <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: '600' }}>
        {quiz.title} results
      </p>

      {/* Options with progress bars */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
        {options.map((opt, idx) => {
          const label   = typeof opt === 'string' ? opt : opt.text;
          const count   = voteCounts[idx] || 0;
          const pct     = totalVotes === 0 ? 0 : Math.round((count / totalVotes) * 100);
          // Only apply colour coding if student answered
          const isRight = answered && correctAnswer !== null && idx === correctAnswer;
          const isWrong = answered && idx === selected && !isRight;
          const isSel   = answered && idx === selected;

          let barColor  = 'var(--accent-primary)';
          let textColor = 'var(--text-primary)';
          let bg        = 'rgba(0,0,0,0.03)';
          let border    = 'transparent';

          if (isRight)      { barColor = '#207C37'; textColor = '#207C37'; bg = 'rgba(32,124,55,0.07)'; border = '#207C37'; }
          else if (isWrong) { barColor = 'var(--danger)'; textColor = 'var(--danger)'; bg = 'rgba(239,68,68,0.07)'; border = 'var(--danger)'; }

          return (
            <div key={idx} style={{
              padding: '0.75rem 0.875rem', borderRadius: '10px',
              border: `2px solid ${border}`, backgroundColor: bg,
              display: 'flex', flexDirection: 'column', gap: '0.3rem',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  {isRight && <CheckCircle size={13} color="#207C37" />}
                  {isWrong && <XCircle    size={13} color="var(--danger)" />}
                  <span style={{ fontSize: '0.9rem', fontWeight: isSel || isRight ? '700' : '500', color: textColor }}>
                    {label}
                    {isSel && <span style={{ fontSize: '0.72rem', marginLeft: '6px', opacity: 0.7 }}>(your answer)</span>}
                  </span>
                </div>
                <span style={{ fontSize: '0.9rem', fontWeight: '700', color: textColor }}>{pct}%</span>
              </div>
              <div style={{ height: '6px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', backgroundColor: barColor, borderRadius: '4px', transition: 'width 0.5s ease' }} />
              </div>
              <span style={{ fontSize: '0.75rem', color: textColor, opacity: 0.75 }}>
                {count} {count === 1 ? 'student' : 'students'}
              </span>
            </div>
          );
        })}
      </div>

      {canClose && (
        <button onClick={onClose} className="btn-secondary" style={{ width: '100%', height: '3rem', marginTop: 'auto' }}>
          Back to Chat
        </button>
      )}
    </div>
  );
};

/* ─────────────────────────────────────────
   Main student component
───────────────────────────────────────── */
const StudentDashboard = () => {
  const [name, setName]         = useState(() => localStorage.getItem('student_name') || '');
  const [nameInput, setNameInput] = useState('');
  const joined = !!name;

  const [messages, setMessages]     = useState([]);
  const [input, setInput]           = useState('');
  const [chatLocked, setChatLocked] = useState(false);
  const [connected, setConnected]   = useState(false);

  const [activeQuiz, setActiveQuiz]   = useState(null);
  const [quizVisible, setQuizVisible] = useState(false);
  const [watcherCount, setWatcherCount] = useState(1245);

  const messagesEndRef = useRef(null);
  const nameRef        = useRef(name);
  useEffect(() => { nameRef.current = name; }, [name]);


  /* ── Socket ── */
  useEffect(() => {
    if (!joined) return;

    const onConnect = () => {
      console.log('[socket] connected');
      setConnected(true);
      socket.emit('join_class', DEMO_CLASS_ID);
    };

    const onDisconnect = () => {
      console.log('[socket] disconnected');
      setConnected(false);
    };

    const onMessage = (msg) => {
      const isOwn = msg.senderName === nameRef.current;
      if (isOwn) {
        // Upgrade the optimistic entry's local ID to the real server ID so
        // admin deletions (which use the server ID) can match it correctly
        setMessages(prev => {
          const idx = prev.findIndex(m => m.isOwn && m.content === msg.content && String(m._id).startsWith('opt_'));
          if (idx === -1) return prev;
          const updated = [...prev];
          updated[idx] = { ...updated[idx], _id: String(msg._id) };
          return updated;
        });
        return;
      }
      setMessages(prev => [...prev, {
        _id: String(msg._id || Date.now()),
        senderName: msg.senderName,
        content: msg.content,
        media: msg.media || null,
        time: new Date(msg.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isOwn: false,
        deleted: false,
      }]);
    };

    const onMessageDeleted = ({ messageId, senderName, content }) => {
      const targetId = String(messageId);
      setMessages(prev => prev.map(m => {
        const byId      = String(m._id) === targetId;
        const byContent = senderName && content
          && m.senderName === senderName
          && m.content === content
          && !m.deleted;
        return (byId || byContent) ? { ...m, deleted: true } : m;
      }));
    };

    const onChatLock = ({ locked }) => setChatLocked(locked);
    const onViewerCount = ({ count }) => setWatcherCount(count);

    const onQuizLaunched = (quiz) => {
      setActiveQuiz(quiz);
      setQuizVisible(true);
    };

    socket.on('connect',          onConnect);
    socket.on('disconnect',       onDisconnect);
    socket.on('receive_message',  onMessage);
    socket.on('message_deleted',  onMessageDeleted);
    socket.on('chat_lock_changed', onChatLock);
    socket.on('viewer_count',      onViewerCount);
    socket.on('quiz_launched',    onQuizLaunched);

    socket.connect();

    return () => {
      socket.off('connect',          onConnect);
      socket.off('disconnect',       onDisconnect);
      socket.off('receive_message',  onMessage);
      socket.off('message_deleted',  onMessageDeleted);
      socket.off('chat_lock_changed', onChatLock);
      socket.off('viewer_count',      onViewerCount);
      socket.off('quiz_launched',    onQuizLaunched);
      socket.disconnect();
    };
  }, [joined]);

  /* Auto-scroll */
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  /* ── Handlers ── */
  const handleJoin = () => {
    const t = nameInput.trim();
    if (!t) return;
    localStorage.setItem('student_name', t);
    setName(t);
  };

  const handleSend = () => {
    const content = input.trim();
    if (!content || chatLocked || !connected) return;

    const optimistic = {
      _id: `opt_${Date.now()}`,
      senderName: name,
      content,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isOwn: true,
      deleted: false,
    };
    setMessages(prev => [...prev, optimistic]);
    socket.emit('send_message', { classId: DEMO_CLASS_ID, senderName: name, content });
    setInput('');
  };

  const handleCloseQuiz = () => {
    setQuizVisible(false);
    setActiveQuiz(null);
  };

  /* ─────────── Name entry ─────────── */
  if (!joined) {
    return (
      <div style={{
        maxWidth: '430px', margin: '0 auto', height: '100dvh',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: '2rem', backgroundColor: 'var(--bg-primary)',
      }}>
        <div style={{
          width: '56px', height: '56px', borderRadius: '14px',
          backgroundColor: 'var(--accent-primary)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          marginBottom: '1.5rem', boxShadow: '0 4px 14px rgba(86,169,232,0.35)',
        }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
              stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
        <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.5rem', fontWeight: '700' }}>Join Class</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem', textAlign: 'center', lineHeight: 1.5 }}>
          Radiology Day 1 · Part B
        </p>
        <input
          value={nameInput}
          onChange={e => setNameInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleJoin()}
          placeholder="Enter your name"
          style={{ marginBottom: '0.75rem' }}
          autoFocus
        />
        <button className="btn-primary" onClick={handleJoin} style={{ width: '100%', height: '3rem' }}>
          Join
        </button>
      </div>
    );
  }

  /* ─────────── Main view ─────────── */
  return (
    <div style={{
      maxWidth: '430px', margin: '0 auto', height: '100dvh',
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
      backgroundColor: '#fff',
    }}>

      {/* Video */}
      <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', flexShrink: 0, backgroundColor: '#111' }}>
        <video
          src="/dr-rajat.mp4"
          autoPlay loop muted playsInline
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
        <div style={{ position: 'absolute', top: '0.75rem', left: '0.75rem' }}>
          <span className="live-badge">LIVE</span>
        </div>
      </div>

      {/* Info bar — logo + watcher count + elapsed */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0.6rem 1rem', flexShrink: 0,
        borderBottom: '1px solid #e2e8f0',
      }}>
        {/* Logo */}
        <svg width="54" height="28" viewBox="0 0 54 28" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M10.5096 24L10.3066 23.8796C9.8084 23.587 9.31659 23.3055 8.84065 23.0333L8.82637 23.0255C8.27427 22.7095 7.74915 22.4108 7.24147 22.1073C6.03416 21.3862 5.20126 20.7996 4.5397 20.2084C3.7179 19.4747 3.14518 18.7098 2.78822 17.8714C2.38684 16.9251 2.25199 15.8755 2.37415 14.6601C2.69621 11.4941 2.43444 9.38245 2.15839 8.16862C2.00133 7.48193 1.82523 7.00328 1.70307 6.72173L1.5 6.26341L1.93946 6.1414C2.06796 6.10543 2.22344 6.06319 2.41223 6.01158C3.01985 5.84733 4.0812 5.56421 5.68831 5.15282C7.3906 4.71484 8.61219 4.42547 9.33563 4.25809C9.73225 4.16737 10.0257 4.10167 10.2193 4.061L10.508 4L10.7984 4.061C10.9919 4.10324 11.2854 4.16737 11.682 4.25809C12.4055 4.4239 13.6271 4.71484 15.3294 5.15282C16.6017 5.47818 17.7345 5.77538 18.6054 6.01158C18.7942 6.06319 18.9497 6.10543 19.0782 6.1414L19.5161 6.26185L19.3146 6.72016C19.194 7.00016 19.0163 7.47881 18.8593 8.16549C18.5832 9.37932 18.3215 11.491 18.6435 14.657C18.7673 15.8724 18.6324 16.9235 18.2326 17.8683C17.8772 18.7067 17.3045 19.4716 16.4827 20.2068C15.8196 20.7981 14.9867 21.3831 13.7794 22.1042C13.2701 22.4092 12.745 22.708 12.1913 23.0239L12.177 23.0318C11.7042 23.3008 11.214 23.5808 10.7127 23.8764L10.5096 23.9969V24ZM2.57722 6.7796C2.71207 7.14406 2.83106 7.55232 2.93101 7.99656C3.35142 9.84389 3.42916 12.112 3.16263 14.7367C3.05316 15.8192 3.16898 16.7452 3.51959 17.568C3.82895 18.2985 4.33663 18.9726 5.07117 19.628C5.69466 20.1849 6.48948 20.7417 7.65237 21.4378C8.1537 21.7382 8.67407 22.0354 9.22616 22.3498C9.64975 22.5922 10.0765 22.8347 10.5096 23.0881C10.9459 22.8331 11.3695 22.5922 11.782 22.356L11.7963 22.3482C12.3468 22.0338 12.8671 21.7366 13.37 21.4363C14.5314 20.7417 15.3278 20.1849 15.9513 19.628C16.6842 18.9726 17.1919 18.2985 17.5012 17.568C17.8503 16.7452 17.9661 15.8192 17.855 14.7367C17.5885 12.112 17.6662 9.84389 18.0867 7.99656C18.1882 7.55232 18.3072 7.14406 18.4404 6.7796C18.4262 6.77647 18.4119 6.77178 18.396 6.76709C17.79 6.60285 16.7318 6.32129 15.131 5.9099C13.4367 5.47349 12.223 5.18567 11.5028 5.01987C11.1109 4.92914 10.8206 4.86657 10.6286 4.82434L10.508 4.79931L10.3875 4.82434C10.1955 4.86501 9.90676 4.92914 9.51331 5.01987C8.79305 5.18567 7.57939 5.47349 5.88503 5.9099C4.2811 6.32129 3.2245 6.60285 2.61847 6.76709C2.60419 6.77178 2.58833 6.77491 2.57405 6.7796H2.57722Z" fill="#2291E5"/>
          <path d="M10.6762 9.14782C11.0506 9.20257 11.3679 9.31519 11.6281 9.48882C12.0073 9.73283 12.2849 10.1489 12.461 10.7402C12.6466 11.3221 12.7386 12.1261 12.7386 13.1522C12.7386 14.1783 12.6466 14.9855 12.461 15.5767C12.2849 16.1586 12.0025 16.5763 11.6154 16.8281C11.2283 17.0721 10.7159 17.1926 10.0813 17.1926H9.57836C9.35942 17.1926 9.18174 17.0174 9.18174 16.8015V8.85062L6.07541 9.93618V10.0113L7.19864 9.95808V16.8469C7.19864 17.044 7.04951 17.2098 6.8512 17.2348L6.14046 17.3224V17.3146L6.12459 17.3193V17.4538H10.2098C11.1157 17.4381 11.9057 17.2692 12.5784 16.9454C13.2923 16.606 13.8476 16.1148 14.2442 15.4719C14.6408 14.829 14.8391 14.0516 14.8391 13.1381C14.8391 12.2246 14.6535 11.4785 14.2839 10.8434C13.9221 10.2005 13.4018 9.70937 12.7244 9.36994C12.1421 9.06804 11.4583 8.89598 10.6746 8.85688V9.14625L10.6762 9.14782Z" fill="#2291E5"/>
          <path d="M25.3209 5.58369H27.348C27.8565 5.58369 28.3077 5.68305 28.7017 5.88179C29.0957 6.08052 29.4003 6.36056 29.6156 6.7219C29.8355 7.07872 29.9455 7.48974 29.9455 7.95496C29.9455 8.42018 29.8355 8.83346 29.6156 9.1948C29.4003 9.55162 29.0957 9.8294 28.7017 10.0281C28.3077 10.2269 27.8565 10.3262 27.348 10.3262H25.3209V5.58369ZM27.3068 9.73681C27.6962 9.73681 28.0375 9.66228 28.3306 9.51323C28.6284 9.36418 28.8575 9.15641 29.0178 8.88992C29.1781 8.61892 29.2583 8.30727 29.2583 7.95496C29.2583 7.60266 29.1781 7.29326 29.0178 7.02678C28.8575 6.75577 28.6284 6.54575 28.3306 6.39669C28.0375 6.24764 27.6962 6.17312 27.3068 6.17312H26.0081V9.73681H27.3068Z" fill="#2291E5"/>
          <path d="M34.7842 7.86689C35.0636 7.94367 35.2835 8.08369 35.4439 8.28694C35.6042 8.48568 35.6844 8.73861 35.6844 9.04575C35.6844 9.45677 35.5263 9.77294 35.2102 9.99426C34.8987 10.2156 34.4429 10.3262 33.8428 10.3262H31.5477V5.58369H33.7054C34.2551 5.58369 34.6788 5.69209 34.9766 5.90889C35.2789 6.12569 35.4301 6.42605 35.4301 6.80997C35.4301 7.05839 35.3706 7.27294 35.2515 7.45361C35.1369 7.63428 34.9812 7.77204 34.7842 7.86689ZM32.2349 6.13247V7.65008H33.6435C33.9963 7.65008 34.2665 7.58685 34.4544 7.46038C34.6468 7.3294 34.743 7.13969 34.743 6.89128C34.743 6.64286 34.6468 6.45541 34.4544 6.32894C34.2665 6.19796 33.9963 6.13247 33.6435 6.13247H32.2349ZM33.8153 9.77746C34.2047 9.77746 34.4979 9.71422 34.6949 9.58776C34.8918 9.46129 34.9903 9.26255 34.9903 8.99155C34.9903 8.46309 34.5987 8.19887 33.8153 8.19887H32.2349V9.77746H33.8153Z" fill="#2291E5"/>
          <path d="M41.7577 10.3262L41.7508 6.87095L40.0123 9.75036H39.6962L37.9577 6.89128V10.3262H37.2981V5.58369H37.8615L39.868 8.91702L41.847 5.58369H42.4105L42.4173 10.3262H41.7577Z" fill="#2291E5"/>
          <path d="M46.5614 10.3804C46.0804 10.3804 45.6452 10.2766 45.2558 10.0688C44.871 9.8565 44.5687 9.56743 44.3488 9.20158C44.1289 8.83121 44.0189 8.41567 44.0189 7.95496C44.0189 7.49426 44.1289 7.08098 44.3488 6.71512C44.5687 6.34475 44.8733 6.05568 45.2627 5.84791C45.6521 5.63563 46.0873 5.52949 46.5683 5.52949C46.9439 5.52949 47.2875 5.59272 47.599 5.71919C47.9105 5.84114 48.1762 6.02407 48.3961 6.26797L47.9495 6.6948C47.5876 6.31991 47.1363 6.13247 46.5958 6.13247C46.2385 6.13247 45.9155 6.21151 45.6269 6.36959C45.3383 6.52768 45.1115 6.74674 44.9466 7.02678C44.7863 7.3023 44.7061 7.61169 44.7061 7.95496C44.7061 8.29823 44.7863 8.60989 44.9466 8.88992C45.1115 9.16544 45.3383 9.38225 45.6269 9.54033C45.9155 9.69842 46.2385 9.77746 46.5958 9.77746C47.1318 9.77746 47.583 9.58776 47.9495 9.20835L48.3961 9.63518C48.1762 9.87908 47.9082 10.0643 47.5921 10.1907C47.2806 10.3172 46.9371 10.3804 46.5614 10.3804Z" fill="#2291E5"/>
          <path d="M49.9261 5.58369H50.6133V10.3262H49.9261V5.58369Z" fill="#2291E5"/>
          <path d="M31.5294 15.3745C32.1982 16.2012 32.5326 17.1784 32.5326 18.3061C32.5326 19.4529 32.1982 20.4349 31.5294 21.252C30.8606 22.0643 29.8452 22.4705 28.4834 22.4705C27.1215 22.4705 26.1062 22.0643 25.4374 21.252C24.7686 20.4349 24.4342 19.4529 24.4342 18.3061C24.4342 17.1784 24.7686 16.2012 25.4374 15.3745C26.1062 14.5479 27.1215 14.1345 28.4834 14.1345C29.8452 14.1345 30.8606 14.5479 31.5294 15.3745ZM28.4761 15.8619C27.8703 15.8619 27.4026 16.0746 27.0731 16.4999C26.7483 16.9204 26.586 17.5225 26.586 18.3061C26.586 19.0898 26.7483 19.6942 27.0731 20.1195C27.4026 20.5448 27.8703 20.7574 28.4761 20.7574C29.0819 20.7574 29.5472 20.5448 29.8719 20.1195C30.1966 19.6942 30.359 19.0898 30.359 18.3061C30.359 17.5225 30.1966 16.9204 29.8719 16.4999C29.5472 16.0746 29.0819 15.8619 28.4761 15.8619Z" fill="#2291E5"/>
          <path d="M38.4967 15.8978C37.7939 15.8978 37.3117 16.1917 37.05 16.7794C36.9143 17.09 36.8464 17.4866 36.8464 17.9692V22.1981H34.7818V14.3997H36.781V15.5394C37.0476 15.138 37.2996 14.8489 37.5371 14.6721C37.9635 14.3567 38.5039 14.1991 39.1582 14.1991C39.9772 14.1991 40.6461 14.4117 41.1646 14.837C41.688 15.2575 41.9498 15.9575 41.9498 16.9371V22.1981H39.827V17.446C39.827 17.0351 39.7713 16.7197 39.6598 16.4999C39.4563 16.0985 39.0685 15.8978 38.4967 15.8978Z" fill="#2291E5"/>
          <path d="M51.396 19.9045C51.3427 20.368 51.0979 20.8387 50.6617 21.3165C49.9832 22.0763 49.0333 22.4562 47.812 22.4562C46.804 22.4562 45.9146 22.136 45.1441 21.4957C44.3735 20.8554 43.9882 19.8137 43.9882 18.3706C43.9882 17.0183 44.3347 15.9814 45.0277 15.2599C45.7256 14.5383 46.6295 14.1776 47.7393 14.1776C48.3985 14.1776 48.9921 14.2994 49.5204 14.5431C50.0487 14.7868 50.4849 15.1715 50.829 15.6971C51.1391 16.1606 51.3403 16.6982 51.4323 17.3098C51.4857 17.6682 51.5075 18.1843 51.4978 18.858H46.0746C46.1037 19.6417 46.3532 20.1912 46.8234 20.5066C47.1093 20.7025 47.4534 20.8005 47.8557 20.8005C48.2821 20.8005 48.6287 20.681 48.8952 20.4421C49.0406 20.3131 49.169 20.1339 49.2805 19.9045H51.396ZM49.3459 17.5105C49.312 16.9705 49.1448 16.562 48.8443 16.2848C48.5487 16.0029 48.1804 15.8619 47.7393 15.8619C47.2595 15.8619 46.8864 16.0101 46.6198 16.3063C46.3581 16.6026 46.1933 17.004 46.1255 17.5105H49.3459Z" fill="#2291E5"/>
        </svg>
        {/* Stats */}
        <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: '500' }}>
          +{watcherCount.toLocaleString()} watching
        </span>
      </div>

      {/* Bottom section: quiz or chat */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: '#fff', overflow: 'hidden' }}>

        {quizVisible && activeQuiz ? (
          <QuizCard key={activeQuiz.id} quiz={activeQuiz} onClose={handleCloseQuiz} />
        ) : (
          <>

            {/* Messages */}
            <div style={{
              flex: 1, overflowY: 'auto', padding: '0.75rem 1rem',
              display: 'flex', flexDirection: 'column', gap: '0.875rem',
              backgroundColor: '#fff',
            }}>
              {messages.length === 0 ? (
                /* Empty state */
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', padding: '2rem 1.5rem' }}>
                  <div style={{
                    width: '80px', height: '80px', borderRadius: '50%',
                    backgroundColor: '#f1f5f9',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Send size={32} color="#cbd5e1" />
                  </div>
                  <p style={{ fontWeight: '700', fontSize: '1rem', color: 'var(--text-primary)', margin: 0, textAlign: 'center' }}>
                    Start a conversation
                  </p>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: 0, textAlign: 'center', lineHeight: 1.5 }}>
                    There are no messages here yet. Start a conversation by sending a message.
                  </p>
                </div>
              ) : messages.map((msg, idx) => {
                const prev = messages[idx - 1];
                // Hide name if the previous non-deleted message is from the same sender
                const isContinuation = prev && prev.senderName === msg.senderName;
                return (
                <div key={msg._id} style={{
                  display: 'flex', flexDirection: 'column',
                  alignItems: msg.isOwn ? 'flex-end' : 'flex-start',
                  marginTop: isContinuation ? '0.2rem' : '0.5rem',
                }}>
                  {/* Name + time above every bubble */}
                  {!msg.deleted && (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', marginBottom: '3px',
                      flexDirection: msg.isOwn ? 'row-reverse' : 'row' }}>
                      {!msg.isOwn && (
                        <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#1e293b' }}>
                          {msg.senderName}
                        </span>
                      )}
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>
                        {msg.isOwn ? 'You' : ''} {msg.time}
                      </span>
                    </div>
                  )}
                  {msg.deleted && msg.senderName === FACULTY ? null
                  : msg.deleted ? (
                    <div style={{
                      padding: '0.5rem 0.875rem', borderRadius: '10px',
                      backgroundColor: 'rgba(0,0,0,0.04)', border: '1px dashed #cbd5e1', maxWidth: '82%',
                    }}>
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                        This message was deleted by admin
                      </span>
                    </div>
                  ) : (
                    <div style={{
                      backgroundColor: msg.isOwn ? 'var(--accent-primary)' : '#f1f5f9',
                      color: msg.isOwn ? '#fff' : 'var(--text-primary)',
                      padding: '0.65rem 0.875rem',
                      borderRadius: msg.isOwn ? '16px 2px 16px 16px' : '2px 16px 16px 16px',
                      maxWidth: '82%', fontSize: '0.9rem',
                      wordBreak: 'break-word', lineHeight: 1.45,
                    }}>
                      {msg.content && (
                        <MessageContent
                          content={msg.content}
                          isFromFaculty={msg.senderName === FACULTY}
                          textColor={msg.isOwn ? '#fff' : 'var(--text-primary)'}
                        />
                      )}
                      {msg.media && <MediaAttachment media={msg.media} />}
                    </div>
                  )}
                </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            {!chatLocked ? (
              <div style={{
                padding: '0.75rem 1rem', borderTop: '1px solid #e2e8f0',
                backgroundColor: '#fff', flexShrink: 0,
              }}>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '0.5rem',
                  backgroundColor: '#f8fafc', borderRadius: '100px',
                  padding: '0.5rem 0.5rem 0.5rem 1rem',
                  border: '1px solid #e2e8f0',
                }}>
                  <input
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSend()}
                    placeholder="Send a message.."
                    disabled={!connected}
                    style={{
                      flex: 1, marginBottom: 0, border: 'none', background: 'transparent',
                      height: '2rem', padding: 0, fontSize: '0.9rem', outline: 'none',
                      boxShadow: 'none',
                    }}
                  />
                  <button
                    onClick={handleSend}
                    disabled={!input.trim() || !connected}
                    style={{
                      width: '36px', height: '36px', borderRadius: '50%', flexShrink: 0,
                      backgroundColor: (!input.trim() || !connected) ? '#e2e8f0' : 'var(--accent-primary)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      cursor: (!input.trim() || !connected) ? 'not-allowed' : 'pointer',
                      transition: 'background-color 0.2s',
                    }}
                  >
                    <Send size={15} color={(!input.trim() || !connected) ? '#94a3b8' : '#fff'} />
                  </button>
                </div>
              </div>
            ) : (
              <div style={{
                padding: '1rem 1.25rem', borderTop: '1px solid #e2e8f0',
                backgroundColor: '#fff', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: '0.5rem',
              }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                  <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                </svg>
                <span style={{ fontSize: '0.875rem', color: '#94a3b8', fontWeight: '500' }}>
                  Chat is disabled by faculty
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default StudentDashboard;
