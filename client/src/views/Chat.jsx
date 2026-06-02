import React, { useState, useEffect, useRef, useCallback } from 'react'; // useCallback kept for isUserBanned
import { ArrowDown, Users, Trash2, Pin, PinOff, UserX, Paperclip, Lock, Unlock, X, Shield, ListChecks } from 'lucide-react';
import socket, { DEMO_CLASS_ID } from '../lib/socket';


const FACULTY = 'Admin (Faculty)';
const BAN_DURATIONS = [
  { label: '10 mins', ms: 10 * 60 * 1000 },
  { label: '30 mins', ms: 30 * 60 * 1000 },
  { label: '60 mins', ms: 60 * 60 * 1000 },
  { label: 'Entire class', ms: null },
];

const Chat = ({ sessionActive = false, sessionType = null, moderatorMode: moderatorModeProp, setModeratorMode: setModeratorModeProp }) => {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [showScrollPill, setShowScrollPill] = useState(false);
  // Single batch: { id, firstMsgId, count, frozen }
  const [unreadBatches, setUnreadBatches] = useState([]);
  const unreadDividerRefs = useRef({});
  // Pending next batch — tracked silently while existing divider is still visible
  const [pendingFirstMsgId, setPendingFirstMsgId] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);
  const pendingScrollIdRef = useRef(null); // triggers scroll after React renders new divider
  const [viewerCount, setViewerCount] = useState(1245);

  const [showModPopup, setShowModPopup] = useState(false);
  const [moderatorModeLocal, setModeratorModeLocal] = useState(false);
  const moderatorMode = moderatorModeProp !== undefined ? moderatorModeProp : moderatorModeLocal;
  const setModeratorMode = setModeratorModeProp ?? setModeratorModeLocal;
  const [chatLocked, setChatLocked] = useState(false);

  const toggleChat = () => {
    const next = !chatLockedRef.current;
    setChatLocked(next);
    setShowScrollPill(false);
    // Notify students of the lock state change
    socket.emit('chat_lock', { classId: DEMO_CLASS_ID, locked: next });
    // Suppress handleScroll during layout shift (banner appearing/disappearing)
    isAutoScrollingRef.current = true;
    atBottomRef.current = true;
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'instant' });
      // Keep suppression a bit longer so layout fully settles before re-enabling scroll tracking
      setTimeout(() => { isAutoScrollingRef.current = false; }, 200);
    }, 0);
    if (!next) {
      setMessages(msgs => {
        const last = msgs[msgs.length - 1];
        if (last?.type === 'system' && last?.content === 'Chat reopened') return msgs;
        return [...msgs, { id: Date.now(), type: 'system', content: 'Chat reopened', time: now() }];
      });
    }
  };
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedMessages, setSelectedMessages] = useState(new Set());
  const [pinnedMessages, setPinnedMessages] = useState([]);
  const [shadowBanned, setShadowBanned] = useState({});
  const [banMenu, setBanMenu] = useState(null);
  const [showBannedPanel, setShowBannedPanel] = useState(false);
  const [mediaFile, setMediaFile] = useState(null);
  const [pinnedOpen, setPinnedOpen] = useState(true);
  const [userProfilePopup, setUserProfilePopup] = useState(null); // null | username string
  const [profileSelectedMsgs, setProfileSelectedMsgs] = useState(new Set());
  const [profileShowBanMenu, setProfileShowBanMenu] = useState(false);

  const messagesEndRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const liveBatchCountRef = useRef(0);
  const messagesRef = useRef([]); // updated each render, readable inside handleScroll
  const atBottomRef = useRef(true);
  const isAutoScrollingRef = useRef(false);
  const fileInputRef = useRef(null);
  const banMenuRef = useRef(null);
  const bannedPanelRef = useRef(null);
  const chatLockedRef = useRef(false);
  const sessionActiveRef = useRef(false);

  useEffect(() => { chatLockedRef.current = chatLocked; }, [chatLocked]);
  useEffect(() => { sessionActiveRef.current = sessionActive; }, [sessionActive]);

  // ── Socket: connect and receive real student messages ──
  useEffect(() => {
    const onConnect = () => {
      console.log('[admin socket] connected');
      socket.emit('join_class', DEMO_CLASS_ID);
    };

    const onMessage = (msg) => {
      // Only surface messages from real students — skip faculty (added locally) and simulation
      if (msg.senderName === FACULTY) return;
      setMessages(prev => [...prev, {
        id: msg._id || Date.now(),
        senderName: msg.senderName,
        content: msg.content,
        time: new Date(msg.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }]);
    };

    socket.on('connect', onConnect);
    socket.on('receive_message', onMessage);
    socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('receive_message', onMessage);
      socket.disconnect();
    };
  }, []);

  // When chat is re-enabled, re-check actual scroll position and re-arm auto-scroll
  useEffect(() => {
    if (!chatLocked) {
      const nowAtBottom = checkAtBottom();
      atBottomRef.current = nowAtBottom;
      if (nowAtBottom) {
        setShowScrollPill(false);
        // Short delay to let the banner removal settle, then snap to bottom
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'instant' });
        }, 50);
      }
    }
  }, [chatLocked]);


  // Shift + Z → toggle mod popup
  useEffect(() => {
    const onKey = (e) => {
      if (e.shiftKey && e.key.toLowerCase() === 'z') setShowModPopup(p => !p);
      if (e.key === 'Escape') { setShowModPopup(false); setBanMenu(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Close ban menu on outside click
  useEffect(() => {
    const onClick = (e) => {
      if (banMenuRef.current && !banMenuRef.current.contains(e.target)) setBanMenu(null);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Close banned-users panel on outside click
  useEffect(() => {
    const onClick = (e) => {
      if (bannedPanelRef.current && !bannedPanelRef.current.contains(e.target)) setShowBannedPanel(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Viewer count fluctuation
  useEffect(() => {
    const fluctuate = () => {
      setViewerCount(prev => Math.max(1200, prev + Math.floor(Math.random() * 6) - 2));
      setTimeout(fluctuate, 1500 + Math.random() * 2500);
    };
    const t = setTimeout(fluctuate, 2000);
    return () => clearTimeout(t);
  }, []);

  // Broadcast the latest viewer count to students after each change
  useEffect(() => {
    socket.emit('viewer_count', { classId: DEMO_CLASS_ID, count: viewerCount });
  }, [viewerCount]);

  const isUserBanned = useCallback((name) => {
    const ban = shadowBanned[name];
    if (!ban) return false;
    if (ban === 'class') return true;
    return Date.now() < ban;
  }, [shadowBanned]);

  const checkAtBottom = () => {
    const el = scrollContainerRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  };

  const handleScroll = () => {
    if (isAutoScrollingRef.current) return;
    const bottom = checkAtBottom();
    atBottomRef.current = bottom;
    if (bottom) {
      setShowScrollPill(false);
      setPendingFirstMsgId(null);
      setPendingCount(0);
      // Freeze live batch — user has scrolled to the bottom and seen all messages
      setUnreadBatches(prev => prev.map(b =>
        !b.frozen ? { ...b, frozen: true, count: liveBatchCountRef.current } : b
      ));
      return;
    }
    // If the live batch divider is now visible, freeze it and hide the pill
    const liveBatch = unreadBatches.find(b => !b.frozen);
    if (liveBatch) {
      const el = unreadDividerRefs.current[liveBatch.id];
      const container = scrollContainerRef.current;
      if (el && container) {
        const elRect = el.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const isVisible = elRect.top >= containerRect.top && elRect.top <= containerRect.bottom;
        if (isVisible) {
          setUnreadBatches(prev => prev.map(b =>
            b.id === liveBatch.id ? { ...b, frozen: true, count: liveBatchCountRef.current } : b
          ));
          setShowScrollPill(false);
        }
      }
    }
  };

  useEffect(() => {
    const latest = messages[messages.length - 1];
    if (atBottomRef.current) {
      // At bottom: auto-scroll and freeze any live batch — user sees all incoming messages
      setShowScrollPill(false);
      setUnreadBatches(prev => prev.map(b =>
        !b.frozen ? { ...b, frozen: true, count: liveBatchCountRef.current } : b
      ));
      isAutoScrollingRef.current = true;
      messagesEndRef.current?.scrollIntoView({ behavior: 'instant' });
      isAutoScrollingRef.current = false;
    } else if (latest && !latest.type) {
      // Scrolled away: add to the live (unfrozen) batch, or start a new one
      setUnreadBatches(prev => {
        const active = prev.find(b => !b.frozen);
        if (active) {
          // Increment live batch — divider count updates in place
          return prev.map(b => b.id === active.id ? { ...b, count: b.count + 1 } : b);
        }
        if (prev.length > 0) {
          // Existing frozen divider — accumulate into pending, don't touch the divider yet
          setPendingFirstMsgId(id => id || latest.id);
          setPendingCount(c => c + 1);
          return prev;
        }
        // No divider at all — start fresh
        return [{ id: `b_${latest.id}`, firstMsgId: latest.id, count: 1, frozen: false }];
      });
      setShowScrollPill(true);
    }
  }, [messages]);

  const scrollToBottom = () => {
    isAutoScrollingRef.current = true;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    atBottomRef.current = true;
    setShowScrollPill(false);
    setTimeout(() => { isAutoScrollingRef.current = false; }, 1000);
  };

  // Tap pill → jump to next unread position and freeze it
  const scrollToBatch = () => {
    const active = unreadBatches.find(b => !b.frozen);

    if (active) {
      // Live batch: scroll to its divider and freeze it
      const el = unreadDividerRefs.current[active.id];
      if (el) {
        isAutoScrollingRef.current = true;
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => { isAutoScrollingRef.current = false; atBottomRef.current = checkAtBottom(); }, 1000);
      }
      setUnreadBatches(prev => prev.map(b => b.id === active.id ? { ...b, frozen: true, count: liveBatchCount } : b));
    } else if (pendingFirstMsgId) {
      // Old divider is frozen + pending messages exist → move divider to pending position
      const newId = `b_${pendingFirstMsgId}`;
      pendingScrollIdRef.current = newId; // will trigger scroll after React renders the new divider
      setUnreadBatches([{ id: newId, firstMsgId: pendingFirstMsgId, count: pendingCount, frozen: false }]);
      setPendingFirstMsgId(null);
      setPendingCount(0);
    }
    setShowScrollPill(false);
  };

  // After React renders the new moved divider, scroll to it
  useEffect(() => {
    if (!pendingScrollIdRef.current) return;
    const el = unreadDividerRefs.current[pendingScrollIdRef.current];
    if (el) {
      pendingScrollIdRef.current = null;
      isAutoScrollingRef.current = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => { isAutoScrollingRef.current = false; atBottomRef.current = checkAtBottom(); }, 1000);
    }
  }, [unreadBatches]);

  const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });


  const textareaRef = useRef(null);
  const resizeTextarea = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 90) + 'px';
  };

  const handleSend = (e) => {
    e.preventDefault();
    const content = newMessage.trim();
    if (!content && !mediaFile) return;
    const msg = { id: Date.now(), senderName: FACULTY, content, time: now(), media: mediaFile || null };
    setMessages(prev => [...prev, msg]);

    if (mediaFile?.file) {
      // Convert media file to base64 and broadcast to students
      const reader = new FileReader();
      reader.onload = (ev) => {
        socket.emit('send_message', {
          classId: DEMO_CLASS_ID,
          senderName: FACULTY,
          content: content || '',
          media: { name: mediaFile.name, type: mediaFile.type, data: ev.target.result },
        });
      };
      reader.readAsDataURL(mediaFile.file);
    } else if (content) {
      socket.emit('send_message', { classId: DEMO_CLASS_ID, senderName: FACULTY, content });
    }

    setNewMessage('');
    setMediaFile(null);
    if (textareaRef.current) textareaRef.current.style.height = '56px';
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(e); }
  };

  const deleteMessage = (id) => {
    setMessages(prev => prev.map(m => m.id === id ? { ...m, deleted: true } : m));
    setPinnedMessages(prev => prev.filter(m => m.id !== id));
    // Include senderName+content as fallback identifiers in case IDs differ across clients
    const target = messagesRef.current.find(m => m.id === id);
    socket.emit('message_deleted', {
      classId: DEMO_CLASS_ID,
      messageId: String(id),
      senderName: target?.senderName,
      content: target?.content,
    });
  };

  const toggleSelect = (id) => {
    setSelectedMessages(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const deleteSelected = () => {
    setMessages(prev => prev.map(m => selectedMessages.has(m.id) ? { ...m, deleted: true } : m));
    setPinnedMessages(prev => prev.filter(m => !selectedMessages.has(m.id)));
    setSelectedMessages(new Set());
    setMultiSelectMode(false);
  };

  const pinMessage = (msg) => {
    if (pinnedMessages.find(p => p.id === msg.id)) return;
    if (pinnedMessages.length >= 2) return;
    setPinnedMessages(prev => [...prev, msg]);
  };
  const unpinMessage = (id) => setPinnedMessages(prev => prev.filter(p => p.id !== id));

  const applyBan = (name, ms) => {
    setShadowBanned(prev => ({ ...prev, [name]: ms === null ? 'class' : Date.now() + ms }));
    setBanMenu(null);
  };
  const unban = (name) => setShadowBanned(prev => { const n = { ...prev }; delete n[name]; return n; });

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) setMediaFile({ name: file.name, type: file.type, url: URL.createObjectURL(file), file });
    e.target.value = '';
  };

  // Custom checkbox component
  const Checkbox = ({ checked, onChange }) => (
    <div onClick={onChange} style={{
      width: '20px', height: '20px', borderRadius: '4px', flexShrink: 0, cursor: 'pointer',
      border: `2px solid ${checked ? 'var(--accent-primary)' : '#cbd5e1'}`,
      backgroundColor: checked ? 'var(--accent-primary)' : 'transparent',
      display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s',
    }}>
      {checked && (
        <svg width="11" height="9" viewBox="0 0 11 9" fill="none">
          <path d="M1 4L4 7.5L10 1" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );

  // Mod action buttons — pin only for admin, shadow ban only for students; always on left
  const ModActions = ({ msg, isFaculty }) => {
    if (!moderatorMode || multiSelectMode) return null;
    const isPinned = !!pinnedMessages.find(p => p.id === msg.id);
    const canPin = pinnedMessages.length < 2;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '6px', alignSelf: 'center', flexShrink: 0 }}>
        {/* Pin: admin messages only */}
        {isFaculty && (isPinned ? (
          <button onClick={() => unpinMessage(msg.id)} title="Unpin" style={{ color: '#ca8a04', padding: '2px' }}><PinOff size={14} /></button>
        ) : canPin ? (
          <button onClick={() => pinMessage(msg)} title="Pin" style={{ color: '#94a3b8', padding: '2px' }}><Pin size={14} /></button>
        ) : null)}
        {/* Shadow ban: student messages only */}
        {!isFaculty && (
          <div style={{ position: 'relative' }}>
            <button onClick={(e) => { e.stopPropagation(); setBanMenu(banMenu?.id === msg.id ? null : { id: msg.id, name: msg.senderName }); }}
              title="Shadow ban" style={{ color: isUserBanned(msg.senderName) ? 'var(--danger)' : '#cbd5e1', padding: '2px' }}>
              <UserX size={14} />
            </button>
            {banMenu?.id === msg.id && (
              <div ref={banMenuRef} style={{ position: 'absolute', top: 'calc(100% + 4px)', right: 0, backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', boxShadow: '0 4px 16px rgba(0,0,0,0.12)', minWidth: '160px', overflow: 'hidden', zIndex: 50 }}>
                <div style={{ padding: '6px 10px', fontSize: '0.75rem', fontWeight: '700', color: '#94a3b8', borderBottom: '1px solid #f1f5f9' }}>
                  Shadow Ban · {banMenu.name.split(' ')[1]}
                </div>
                {isUserBanned(banMenu.name) ? (
                  <button onClick={() => unban(banMenu.name)} style={{ width: '100%', padding: '8px 12px', textAlign: 'left', fontSize: '0.85rem', color: 'var(--success)', fontWeight: '600' }}>
                    ✓ Remove ban
                  </button>
                ) : BAN_DURATIONS.map(d => (
                  <button key={d.label} onClick={() => applyBan(banMenu.name, d.ms)}
                    style={{ width: '100%', padding: '8px 12px', textAlign: 'left', fontSize: '0.85rem', color: '#1e293b', display: 'block' }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = '#f8fafc'}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                    Ban {d.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <button onClick={() => deleteMessage(msg.id)} title="Delete" style={{ color: 'var(--danger)', padding: '2px' }}><Trash2 size={14} /></button>
      </div>
    );
  };

  // Derive unread counts from the real messages array — immune to counting drift
  const _currentBatch = unreadBatches[0];
  const _batchStartIdx = _currentBatch ? messages.findIndex(m => m.id === _currentBatch.firstMsgId) : -1;
  const liveBatchCount = _batchStartIdx >= 0 ? messages.slice(_batchStartIdx).filter(m => !m.type).length : 0;
  liveBatchCountRef.current = liveBatchCount; // keep ref in sync for handleScroll
  messagesRef.current = messages;            // keep ref in sync for deleteMessage
  // Frozen batches show the count locked at freeze time; live batches show the real-time count
  const batchCount = _currentBatch?.frozen ? (_currentBatch.count || 0) : liveBatchCount;
  const _pendingStartIdx = pendingFirstMsgId ? messages.findIndex(m => m.id === pendingFirstMsgId) : -1;
  const derivedPendingCount = _pendingStartIdx >= 0 ? messages.slice(_pendingStartIdx).filter(m => !m.type).length : 0;

  return (
    <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>

      {/* Viewer count + mod toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Users size={16} color="var(--text-primary)" strokeWidth={2.5} />
          <span style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)' }}>
            {viewerCount.toLocaleString()}+ watching
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>

            {/* Disable / Enable Chat — always visible */}
            <button onClick={toggleChat} title={chatLocked ? 'Enable chat' : 'Disable chat'}
              style={{ padding: '5px 8px', borderRadius: '8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', color: chatLocked ? 'var(--danger)' : 'var(--text-secondary)', backgroundColor: chatLocked ? 'rgba(239,68,68,0.08)' : 'transparent' }}>
              {chatLocked ? <Lock size={15} /> : <Unlock size={15} />}
              <span style={{ fontSize: '0.6rem', fontWeight: '600', lineHeight: 1 }}>{chatLocked ? 'Enable Chat' : 'Disable Chat'}</span>
            </button>

          {moderatorMode && (
            <>

            {/* Multi-select */}
            <button onClick={() => { setMultiSelectMode(p => !p); setSelectedMessages(new Set()); }} title="Multi-select"
              style={{ padding: '5px 8px', borderRadius: '8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', color: multiSelectMode ? 'var(--accent-primary)' : 'var(--text-secondary)', backgroundColor: multiSelectMode ? 'rgba(86,169,232,0.08)' : 'transparent' }}>
              <ListChecks size={15} />
              <span style={{ fontSize: '0.6rem', fontWeight: '600', lineHeight: 1 }}>Multi-select</span>
            </button>

            {/* Banned users */}
            <div style={{ position: 'relative' }} ref={bannedPanelRef}>
              {(() => {
                const banCount = Object.keys(shadowBanned).filter(n => isUserBanned(n)).length;
                return (
                  <button onClick={() => setShowBannedPanel(p => !p)} title="Banned users"
                    style={{ padding: '5px 8px', borderRadius: '8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', color: 'var(--text-secondary)', backgroundColor: showBannedPanel ? 'rgba(239,68,68,0.08)' : 'transparent', position: 'relative' }}>
                    <UserX size={15} />
                    <span style={{ fontSize: '0.6rem', fontWeight: '600', lineHeight: 1 }}>
                      Banned{banCount > 0 ? ` ${banCount}` : ''}
                    </span>
                  </button>
                );
              })()}


              {showBannedPanel && (() => {
                const activeBans = Object.keys(shadowBanned).filter(n => isUserBanned(n));
                return (
                  <div style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', boxShadow: '0 4px 20px rgba(0,0,0,0.12)', minWidth: '210px', zIndex: 50, overflow: 'hidden' }}>
                    <div style={{ padding: '8px 12px', fontSize: '0.72rem', fontWeight: '700', color: '#94a3b8', borderBottom: '1px solid #f1f5f9', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Shadow Banned · {activeBans.length} user{activeBans.length !== 1 ? 's' : ''}
                    </div>
                    {activeBans.length === 0 ? (
                      <div style={{ padding: '14px 12px', fontSize: '0.85rem', color: '#94a3b8', textAlign: 'center' }}>No active bans</div>
                    ) : activeBans.map(name => (
                      <div key={name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 12px', borderBottom: '1px solid #f8fafc' }}>
                        <div>
                          <span style={{ fontSize: '0.85rem', fontWeight: '600', color: '#1e293b', display: 'block' }}>{name}</span>
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            {shadowBanned[name] === 'class' ? 'Entire class' : `Until ${new Date(shadowBanned[name]).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                          </span>
                        </div>
                        <button onClick={() => unban(name)} style={{ fontSize: '0.75rem', color: 'var(--success)', fontWeight: '600', padding: '3px 8px', borderRadius: '5px', backgroundColor: 'rgba(16,185,129,0.1)', flexShrink: 0 }}>
                          Unban
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            </>
          )}
        </div>
      </div>


      <div className="glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', backgroundColor: '#ffffff', position: 'relative' }}>

        {/* Overlay — only during an active quiz or poll */}
        {sessionActive && (
          <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderRadius: '12px', padding: '1.5rem' }}>
            <span style={{ fontSize: '18px', fontWeight: '700', color: '#ffffff', textAlign: 'center', lineHeight: 1.4 }}>
              {sessionType === 'quiz' ? 'Quiz' : 'Poll'} is in progress,<br />chat is disabled.
            </span>
          </div>
        )}

        {/* Pinned messages accordion */}
        {pinnedMessages.length > 0 && (
          <div style={{ borderBottom: '1px solid #e2e8f0', marginBottom: '0.5rem' }}>
            {/* Accordion header */}
            <button
              onClick={() => setPinnedOpen(p => !p)}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 4px', marginBottom: pinnedOpen ? '0.5rem' : '0.5rem', cursor: 'pointer', color: '#ca8a04' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Pin size={13} />
                <span style={{ fontSize: '0.8rem', fontWeight: '700' }}>{pinnedMessages.length} Pinned {pinnedMessages.length === 1 ? 'Message' : 'Messages'}</span>
              </div>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ca8a04" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                style={{ transform: pinnedOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>
                <path d="M2 5l5 5 5-5" />
              </svg>
            </button>
            {/* Accordion body */}
            {pinnedOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingBottom: '0.5rem' }}>
                {pinnedMessages.map(p => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', padding: '8px 10px', backgroundColor: '#fef9c3', borderRadius: '8px' }}>
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#ca8a04', display: 'block', marginBottom: '2px' }}>{p.senderName}</span>
                      <span style={{ fontSize: '0.85rem', color: '#1e293b', lineHeight: '1.4' }}>{p.content}</span>
                    </div>
                    {moderatorMode && (
                      <button onClick={() => unpinMessage(p.id)} style={{ color: '#94a3b8', padding: '2px', flexShrink: 0 }}><X size={13} /></button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Chat disabled banner */}
        {chatLocked && (
          <div style={{ backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '8px', padding: '0.6rem 1rem', marginBottom: '0.5rem', textAlign: 'center' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--danger)' }}>Chat box is disabled for students.</span>
          </div>
        )}

        {/* Messages */}
        <div ref={scrollContainerRef} onScroll={handleScroll}
          style={{ flex: 1, overflowY: 'auto', paddingRight: '0.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {messages.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginTop: 'auto', marginBottom: 'auto' }}>No messages yet</p>
          ) : (
            messages.map((msg) => {
              const batch = unreadBatches.find(b => b.firstMsgId === msg.id);
              if (msg.type === 'system') {
                return (
                  <div key={msg.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.25rem 0' }}>
                    <div style={{ flex: 1, height: '1px', backgroundColor: '#cbd5e1' }} />
                    <span style={{ fontSize: '16px', color: '#94a3b8', whiteSpace: 'nowrap', fontWeight: '400' }}>
                      {msg.content} · {msg.time}
                    </span>
                    <div style={{ flex: 1, height: '1px', backgroundColor: '#cbd5e1' }} />
                  </div>
                );
              }
              const isFaculty = msg.senderName === FACULTY;
              const isSelected = selectedMessages.has(msg.id);
              return (
                <React.Fragment key={msg.id}>
                {batch && (
                  <div ref={el => { if (el) unreadDividerRefs.current[batch.id] = el; }}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--accent-primary)', opacity: 0.4 }} />
                    <span style={{ fontSize: '13px', color: 'var(--accent-primary)', whiteSpace: 'nowrap', fontWeight: '600' }}>
                      {batchCount} unread message{batchCount !== 1 ? 's' : ''}
                    </span>
                    <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--accent-primary)', opacity: 0.4 }} />
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: isFaculty && !multiSelectMode ? 'flex-end' : 'flex-start' }}>

                  {/* Checkbox (multi-select) — left side always */}
                  {multiSelectMode && (
                    <div style={{ display: 'flex', alignItems: 'center', alignSelf: 'center' }}>
                      <Checkbox checked={isSelected} onChange={() => toggleSelect(msg.id)} />
                    </div>
                  )}

                  {/* Message column */}
                  <div style={{ display: 'flex', flexDirection: 'column', maxWidth: '85%',
                    alignSelf: isFaculty ? 'flex-end' : 'flex-start',
                    marginLeft: isFaculty ? 'auto' : 0 }}>

                    {/* Name + time */}
                    <div style={{ display: 'flex', alignItems: 'baseline', flexDirection: isFaculty ? 'row-reverse' : 'row', gap: '0.5rem', marginBottom: '0.25rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span
                          onClick={() => { if (moderatorMode && !isFaculty) { setUserProfilePopup(msg.senderName); setProfileSelectedMsgs(new Set()); setProfileShowBanMenu(false); } }}
                          style={{ fontSize: '0.9rem', fontWeight: '600', color: '#1e293b', cursor: moderatorMode && !isFaculty ? 'pointer' : 'default', textDecoration: moderatorMode && !isFaculty ? 'underline dotted #94a3b8' : 'none' }}
                        >{msg.senderName}</span>
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{msg.time}</span>
                    </div>

                    {/* Bubble row — faculty: row-reverse so bubble sits on the far right */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexDirection: isFaculty ? 'row-reverse' : 'row' }}>

                      {/* Bubble — clickable to select when multi-select is active */}
                      <div
                        onClick={multiSelectMode ? () => toggleSelect(msg.id) : undefined}
                        style={{
                          backgroundColor: isFaculty ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                          padding: '0.75rem 1rem',
                          borderRadius: isFaculty ? '12px 2px 12px 12px' : '2px 12px 12px 12px',
                          wordBreak: 'break-word',
                          cursor: multiSelectMode ? 'pointer' : 'default',
                          opacity: msg.deleted ? 0.5 : 1,
                          outline: multiSelectMode && isSelected ? '2px solid var(--accent-primary)' : 'none',
                        }}>
                        {msg.deleted ? (
                          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
                            <div>
                              {msg.content && <div style={{ color: isFaculty ? '#ffffff' : 'var(--text-primary)' }}>{msg.content}</div>}
                              {msg.media && (
                                <div style={{ marginTop: msg.content ? '0.5rem' : 0 }}>
                                  {msg.media.type.startsWith('image/') ? (
                                    <img src={msg.media.url} alt="attachment" style={{ maxWidth: '100%', borderRadius: '6px', display: 'block' }} />
                                  ) : (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: isFaculty ? '#fff' : 'var(--accent-primary)' }}>
                                      <Paperclip size={14} /> {msg.media.name}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                            <span style={{
                              flexShrink: 0, alignSelf: 'center',
                              fontSize: '0.7rem', fontWeight: '700',
                              backgroundColor: 'rgba(0,0,0,0.18)', color: isFaculty ? '#fff' : '#374151',
                              padding: '2px 8px', borderRadius: '100px',
                            }}>Deleted</span>
                          </div>
                        ) : (
                          <>
                            {msg.content && <div style={{ color: isFaculty ? '#ffffff' : 'inherit' }}>{msg.content}</div>}
                            {msg.media && (
                              <div style={{ marginTop: msg.content ? '0.5rem' : 0 }}>
                                {msg.media.type.startsWith('image/') ? (
                                  <img src={msg.media.url} alt="attachment" style={{ maxWidth: '100%', borderRadius: '6px' }} />
                                ) : (
                                  <a href={msg.media.url} target="_blank" rel="noreferrer"
                                    style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: isFaculty ? '#fff' : 'var(--accent-primary)' }}>
                                    <Paperclip size={14} /> {msg.media.name}
                                  </a>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Mod actions — hidden once message is deleted */}
                      {!msg.deleted && <ModActions msg={msg} isFaculty={isFaculty} />}
                    </div>
                  </div>
                </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Scroll bar — edge-to-edge, attached to divider */}
        {showScrollPill && (() => {
          const activeBatch = unreadBatches.find(b => !b.frozen);
          const count = activeBatch ? batchCount : derivedPendingCount;
          return (
            <button
              onClick={scrollToBatch}
              style={{
                width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1px',
                backgroundColor: count >= 8 ? '#8C4747' : 'var(--accent-primary)',
                color: '#fff', height: '56px', padding: 0, borderRadius: '4px',
                borderTop: '1px solid rgba(255,255,255,0.15)',
                transition: 'background-color 0.3s ease', flexShrink: 0,
              }}
            >
              {count > 0 && (
                <span style={{ fontSize: '1rem', fontWeight: '700', lineHeight: 1 }}>
                  {count} new message{count !== 1 ? 's' : ''}
                </span>
              )}
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '16px', fontWeight: '500', opacity: 0.9 }}>
                {count > 0 ? 'Scroll to unread' : 'Scroll to latest'} <ArrowDown size={14} />
              </span>
            </button>
          );
        })()}

        {/* Multi-select delete bar */}
        {multiSelectMode && selectedMessages.size > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.75rem', backgroundColor: '#fef2f2', borderRadius: '8px', marginTop: '0.5rem', border: '1px solid #fecaca' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--danger)', fontWeight: '600' }}>{selectedMessages.size} selected</span>
            <button onClick={deleteSelected} className="btn-danger" style={{ padding: '6px 14px', height: 'auto', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Trash2 size={14} /> Delete
            </button>
          </div>
        )}

        {moderatorMode && (
          <>
            {mediaFile && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: '500', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0' }}>
                {mediaFile.name}
                <button type="button" onClick={() => setMediaFile(null)} style={{ color: '#94a3b8', padding: '1px', marginLeft: '2px' }}><X size={11} /></button>
              </div>
            )}
            <form onSubmit={handleSend} style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem', borderTop: (chatLocked || mediaFile) ? 'none' : '1px solid #e2e8f0', paddingTop: (chatLocked || mediaFile) ? 0 : '1rem', alignItems: 'center' }}>
              <input ref={fileInputRef} type="file" accept="image/*,.pdf" onChange={handleFileChange} style={{ display: 'none' }} />
              <button type="button" onClick={() => fileInputRef.current?.click()} title="Attach file"
                style={{ color: 'var(--accent-primary)', flexShrink: 0, width: '56px', height: '56px', borderRadius: '8px', backgroundColor: 'rgba(86,169,232,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Paperclip size={18} />
              </button>
              <textarea ref={textareaRef} value={newMessage}
                onChange={e => { setNewMessage(e.target.value); resizeTextarea(); }}
                onKeyDown={handleKeyDown} placeholder="Type a message..." rows={1}
                style={{ flex: 1, marginBottom: 0, backgroundColor: '#f1f5f9', minHeight: '56px', height: '56px', maxHeight: '90px', resize: 'none', overflowY: 'auto', lineHeight: '1.5', padding: '0.75rem 1rem', width: '100%' }} />
              <button type="submit" className="btn-primary" style={{ whiteSpace: 'nowrap', height: '56px', flexShrink: 0 }}>Send</button>
            </form>
          </>
        )}
      </div>

      {/* User Profile Popup */}
      {userProfilePopup && (() => {
        const userMsgs = messages.filter(m => m.senderName === userProfilePopup);
        const isBanned = isUserBanned(userProfilePopup);
        const toggleProfileMsg = (id) => setProfileSelectedMsgs(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
        const deleteProfileSelected = () => {
          setMessages(prev => prev.filter(m => !profileSelectedMsgs.has(m.id)));
          setPinnedMessages(prev => prev.filter(m => !profileSelectedMsgs.has(m.id)));
          setProfileSelectedMsgs(new Set());
        };
        const deleteProfileMsg = (id) => {
          deleteMessage(id);
          setProfileSelectedMsgs(prev => { const n = new Set(prev); n.delete(id); return n; });
        };
        return (
          <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={(e) => { if (e.target === e.currentTarget) { setUserProfilePopup(null); setProfileShowBanMenu(false); } }}>
            <div style={{ backgroundColor: '#fff', borderRadius: '16px', width: '440px', maxWidth: '95vw', maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.2)', overflow: 'hidden' }}>

              {/* Header */}
              <div style={{ padding: '1.25rem 1.25rem 1rem', borderBottom: '1px solid #f1f5f9' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: profileShowBanMenu ? '1rem' : 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Users size={18} color="#64748b" />
                    </div>
                    <div>
                      <p style={{ fontWeight: '700', fontSize: '0.95rem', margin: 0, color: '#1e293b' }}>{userProfilePopup}</p>
                      <p style={{ fontSize: '0.75rem', color: '#94a3b8', margin: 0 }}>{userMsgs.length} message{userMsgs.length !== 1 ? 's' : ''} in this session</p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {/* Shadow Ban button + dropdown */}
                    <div style={{ position: 'relative' }}>
                      <button
                        onClick={() => { if (isBanned) { unban(userProfilePopup); setProfileShowBanMenu(false); } else setProfileShowBanMenu(p => !p); }}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '6px 12px', borderRadius: '8px', fontSize: '0.8rem', fontWeight: '600', backgroundColor: isBanned ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.08)', color: isBanned ? 'var(--success)' : 'var(--danger)' }}>
                        <UserX size={13} />{isBanned ? 'Unban' : 'Ban'}
                      </button>
                      {profileShowBanMenu && !isBanned && (
                        <div style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', boxShadow: '0 4px 20px rgba(0,0,0,0.12)', overflow: 'hidden', zIndex: 10, minWidth: '140px' }}>
                          {BAN_DURATIONS.map(d => (
                            <button key={d.label} onClick={() => { applyBan(userProfilePopup, d.ms); setProfileShowBanMenu(false); }}
                              style={{ width: '100%', padding: '9px 14px', textAlign: 'left', fontSize: '0.85rem', color: 'var(--danger)', fontWeight: '600', display: 'block' }}
                              onMouseEnter={e => e.currentTarget.style.backgroundColor = '#fef2f2'}
                              onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                              {d.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button onClick={() => { setUserProfilePopup(null); setProfileShowBanMenu(false); }} style={{ color: '#94a3b8', padding: '4px' }}><X size={18} /></button>
                  </div>
                </div>
              </div>

              {/* Messages list */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '0.75rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {userMsgs.length === 0 ? (
                  <p style={{ color: '#94a3b8', textAlign: 'center', marginTop: '2rem', fontSize: '0.9rem' }}>No messages from this user.</p>
                ) : userMsgs.map(m => {
                  const checked = profileSelectedMsgs.has(m.id);
                  return (
                    <div key={m.id} onClick={() => !m.deleted && toggleProfileMsg(m.id)} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', padding: '0.6rem 0.75rem', borderRadius: '8px', backgroundColor: m.deleted ? '#f8fafc' : checked ? 'rgba(86,169,232,0.08)' : '#f8fafc', border: `1px solid ${!m.deleted && checked ? 'rgba(86,169,232,0.3)' : 'transparent'}`, cursor: m.deleted ? 'default' : 'pointer', opacity: m.deleted ? 0.5 : 1 }}>
                      {/* Checkbox — hidden for deleted messages */}
                      {!m.deleted && (
                        <div onClick={e => e.stopPropagation()}>
                          <Checkbox checked={checked} onChange={() => toggleProfileMsg(m.id)} />
                        </div>
                      )}
                      {/* Content */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: '0.875rem', color: '#1e293b', margin: 0, lineHeight: '1.4' }}>{m.content || <em style={{ color: '#94a3b8' }}>[media attachment]</em>}</p>
                        <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{m.time}</span>
                      </div>
                      {/* Deleted tag or Delete button */}
                      {m.deleted ? (
                        <span style={{ flexShrink: 0, alignSelf: 'center', fontSize: '0.7rem', fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.18)', color: '#374151', padding: '2px 8px', borderRadius: '100px' }}>Deleted</span>
                      ) : (
                        <button onClick={(e) => { e.stopPropagation(); deleteProfileMsg(m.id); }} style={{ color: 'var(--danger)', padding: '2px', flexShrink: 0 }} title="Delete">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Footer — bulk actions */}
              {profileSelectedMsgs.size > 0 && (
                <div style={{ padding: '0.75rem 1.25rem', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fef2f2' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--danger)' }}>{profileSelectedMsgs.size} selected</span>
                  <button onClick={deleteProfileSelected} className="btn-danger" style={{ padding: '6px 14px', height: 'auto', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Trash2 size={14} /> Delete selected
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Moderator Settings Popup */}
      {showModPopup && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowModPopup(false); }}>
          <div style={{ backgroundColor: '#fff', borderRadius: '16px', padding: '1.75rem', width: '360px', maxWidth: '90vw', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Shield size={20} color="var(--accent-primary)" />
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Moderator Settings</h2>
              </div>
              <button onClick={() => setShowModPopup(false)} style={{ color: '#94a3b8' }}><X size={18} /></button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.875rem 1rem', backgroundColor: moderatorMode ? 'rgba(86,169,232,0.08)' : '#f8fafc', borderRadius: '10px', border: `1px solid ${moderatorMode ? 'var(--accent-primary)' : '#e2e8f0'}`, marginBottom: '1.25rem' }}>
              <div>
                <p style={{ fontWeight: '700', fontSize: '0.95rem', margin: 0 }}>Moderator Mode</p>
                <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>{moderatorMode ? 'Active — controls visible' : 'Off — standard view'}</p>
              </div>
              <button onClick={() => setModeratorMode(p => !p)}
                style={{ width: '44px', height: '24px', borderRadius: '100px', backgroundColor: moderatorMode ? 'var(--accent-primary)' : '#cbd5e1', position: 'relative', transition: 'background-color 0.2s', flexShrink: 0 }}>
                <span style={{ position: 'absolute', top: '2px', left: moderatorMode ? '22px' : '2px', width: '20px', height: '20px', borderRadius: '50%', backgroundColor: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
              </button>
            </div>

            <p style={{ fontSize: '0.8rem', fontWeight: '700', color: '#94a3b8', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>When enabled</p>
            {[
              { icon: <Trash2 size={14} />, label: 'Delete any message' },
              { icon: <Paperclip size={14} />, label: 'Attach images & PDFs' },
              { icon: <Lock size={14} />, label: 'Pause / resume student chat' },
              { icon: <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="0.5" y="0.5" width="5" height="5" rx="0.8"/><rect x="8.5" y="0.5" width="5" height="5" rx="0.8"/><rect x="0.5" y="8.5" width="5" height="5" rx="0.8"/><path d="M9 11.5l1.2 1.2 2.5-2.5"/></svg>, label: 'Multi-select & bulk delete' },
              { icon: <Pin size={14} />, label: 'Pin up to 2 messages' },
              { icon: <UserX size={14} />, label: 'Shadow ban students' },
            ].map(f => (
              <div key={f.label} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '6px 0', color: moderatorMode ? '#1e293b' : '#94a3b8' }}>
                <span style={{ color: moderatorMode ? 'var(--accent-primary)' : '#cbd5e1' }}>{f.icon}</span>
                <span style={{ fontSize: '0.875rem' }}>{f.label}</span>
              </div>
            ))}

            <p style={{ fontSize: '0.75rem', color: '#cbd5e1', marginTop: '1rem', textAlign: 'center' }}>
              Press <kbd style={{ backgroundColor: '#f1f5f9', padding: '1px 5px', borderRadius: '4px', fontSize: '0.7rem' }}>⇧ Shift</kbd> + <kbd style={{ backgroundColor: '#f1f5f9', padding: '1px 5px', borderRadius: '4px', fontSize: '0.7rem' }}>Z</kbd> to toggle this panel
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default Chat;
