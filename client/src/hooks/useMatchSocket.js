import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { apiRequest } from '../lib/api';
import {
  isNotificationSupported,
  getNotificationPermission,
  shouldNotifyWicket,
  buildWicketNotificationPayload,
} from '../utils/wicketNotifications';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000';

export function useMatchSocket(matchId = 'demo') {
  const [scoreboard, setScoreboard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [lastScoredEvent, setLastScoredEvent] = useState(null);
  const [inningsSummary, setInningsSummary] = useState(null);
  const [intervalMs, setIntervalMs] = useState(3000);
  const [connected, setConnected] = useState(false);
  const [simulatedDisconnect, setSimulatedDisconnect] = useState(false);
  const [catchUpBanner, setCatchUpBanner] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Wicket Push Notification state (auto-enabled if already granted)
  const [notificationPermission, setNotificationPermission] = useState(() =>
    getNotificationPermission()
  );
  const [wicketAlertsEnabled, setWicketAlertsEnabled] = useState(
    () => getNotificationPermission() === 'granted'
  );
  const [notificationNotice, setNotificationNotice] = useState('');
  const [wicketToast, setWicketToast] = useState(null);

  const lastSeqRef = useRef(0);
  const socketRef = useRef(null);
  const hasConnectedOnceRef = useRef(false);
  const wasDisconnectedRef = useRef(false);
  const isGenuineReconnectRef = useRef(false);
  const bannerTimerRef = useRef(null);
  const notifiedWicketSeqsRef = useRef(new Set());
  const wicketAlertsEnabledRef = useRef(wicketAlertsEnabled);
  wicketAlertsEnabledRef.current = wicketAlertsEnabled;
  const toastTimerRef = useRef(null);

  // Request browser notification permission automatically on site visit when 'default'
  useEffect(() => {
    if (!isNotificationSupported()) return;
    if (window.Notification.permission === 'granted') {
      setWicketAlertsEnabled(true);
      setNotificationPermission('granted');
      return;
    }
    if (window.Notification.permission === 'default') {
      window.Notification.requestPermission()
        .then((perm) => {
          setNotificationPermission(perm);
          if (perm === 'granted') {
            setWicketAlertsEnabled(true);
          } else if (perm === 'denied') {
            setWicketAlertsEnabled(false);
            setNotificationNotice(
              'Notification permission was denied. Enable notifications in your browser site settings.'
            );
          }
        })
        .catch(() => {
          // Some browsers require a user gesture; user can click Wicket Alerts button
        });
    }
  }, []);

  const showCatchUpBanner = useCallback((msg, durationMs = 3000) => {
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    setCatchUpBanner(msg);
    bannerTimerRef.current = setTimeout(() => {
      setCatchUpBanner(null);
    }, durationMs);
  }, []);

  const toggleWicketAlerts = useCallback(async () => {
    setNotificationNotice('');
    if (!isNotificationSupported()) {
      setNotificationPermission('unsupported');
      setWicketAlertsEnabled(false);
      setNotificationNotice('Browser notifications are not supported in this browser.');
      return;
    }

    if (wicketAlertsEnabled) {
      setWicketAlertsEnabled(false);
      return;
    }

    let perm = window.Notification.permission;
    if (perm === 'default') {
      perm = await window.Notification.requestPermission();
    }
    setNotificationPermission(perm);

    if (perm === 'granted') {
      setWicketAlertsEnabled(true);
    } else if (perm === 'denied') {
      setWicketAlertsEnabled(false);
      setNotificationNotice(
        'Notification permission was denied. Enable notifications in your browser site settings.'
      );
    }
  }, [wicketAlertsEnabled]);

  const loadInitialState = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [matchRes, chatRes, lbRes] = await Promise.all([
        apiRequest(`/api/matches/${matchId}`),
        apiRequest(`/api/matches/${matchId}/chat`),
        apiRequest(`/api/matches/${matchId}/leaderboard`),
      ]);
      setScoreboard(matchRes.scoreboard);
      const initialBalls = matchRes.balls || [];
      setBalls(initialBalls);
      // Mark all historical balls so initial load never triggers wicket notifications
      for (const b of initialBalls) {
        if (b.is_wicket) notifiedWicketSeqsRef.current.add(b.seq);
      }
      if (initialBalls.length > 0) {
        lastSeqRef.current = initialBalls[initialBalls.length - 1].seq;
      } else if (matchRes.scoreboard?.lastSeq) {
        lastSeqRef.current = matchRes.scoreboard.lastSeq;
      }
      setChatMessages(chatRes.messages || []);
      setLeaderboard(lbRes.leaderboard || []);
    } catch (err) {
      setError(err.message || 'Failed to load live match data');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    let active = true;
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      autoConnect: false,
    });
    socketRef.current = socket;

    const joinWithLastSeq = () => {
      socket.emit('match:join', {
        matchId,
        last_seq: lastSeqRef.current,
      });
    };

    socket.on('connect', () => {
      setConnected(true);
      setSimulatedDisconnect(false);
      if (!hasConnectedOnceRef.current) {
        hasConnectedOnceRef.current = true;
        isGenuineReconnectRef.current = false;
      } else if (wasDisconnectedRef.current) {
        isGenuineReconnectRef.current = true;
        wasDisconnectedRef.current = false;
      }
      joinWithLastSeq();
    });

    socket.on('disconnect', () => {
      setConnected(false);
      if (hasConnectedOnceRef.current) {
        wasDisconnectedRef.current = true;
      }
    });

    socket.on('match:replay', ({ balls: replayed }) => {
      if (!replayed?.length) {
        isGenuineReconnectRef.current = false;
        return;
      }
      // Record replayed wickets so they never trigger notifications
      for (const b of replayed) {
        if (b.is_wicket) notifiedWicketSeqsRef.current.add(b.seq);
      }

      if (isGenuineReconnectRef.current) {
        isGenuineReconnectRef.current = false;
        showCatchUpBanner('Connection restored successfully', 3000);
      }
      setBalls((prev) => {
        const seen = new Set(prev.map((b) => b.seq));
        const merged = [...prev];
        for (const b of replayed) {
          if (!seen.has(b.seq)) {
            merged.push(b);
            seen.add(b.seq);
          }
        }
        merged.sort((a, b) => a.seq - b.seq);
        if (merged.length) {
          lastSeqRef.current = Math.max(lastSeqRef.current, merged[merged.length - 1].seq);
        }
        return merged.slice(-80);
      });
      apiRequest(`/api/matches/${matchId}`)
        .then((res) => {
          if (res?.scoreboard) setScoreboard(res.scoreboard);
        })
        .catch(() => {});
    });

    socket.on('ball:new', ({ ball, scoreboard: nextBoard }) => {
      if (nextBoard) setScoreboard(nextBoard);
      if (!ball) return;

      if (ball.is_wicket && !notifiedWicketSeqsRef.current.has(ball.seq)) {
        const payload = buildWicketNotificationPayload(ball, nextBoard);
        const perm = getNotificationPermission();

        if (
          shouldNotifyWicket({
            ball,
            alertsEnabled: wicketAlertsEnabledRef.current,
            permission: perm,
            notifiedSeqs: notifiedWicketSeqsRef.current,
            isReplay: false,
          })
        ) {
          try {
            new window.Notification(payload.title, {
              body: payload.body,
              tag: payload.tag,
            });
          } catch {
            // Ignore browser Notification constructor errors
          }
        }

        notifiedWicketSeqsRef.current.add(ball.seq);
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setWicketToast({ seq: ball.seq, title: payload.title, body: payload.body });
        toastTimerRef.current = setTimeout(() => setWicketToast(null), 6000);
      }

      lastSeqRef.current = Math.max(lastSeqRef.current, ball.seq);
      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        return [...prev, ball].slice(-80);
      });
    });

    socket.on('ball:commentary', ({ seq, commentary }) => {
      setBalls((prev) =>
        prev.map((b) => (b.seq === seq ? { ...b, commentary } : b))
      );
    });

    socket.on('innings:summary', (payload) => {
      if (payload) setInningsSummary(payload);
    });

    socket.on('match:state', ({ scoreboard: nextBoard, reset, intervalMs: nextInterval }) => {
      if (nextBoard) setScoreboard(nextBoard);
      if (typeof nextInterval === 'number') setIntervalMs(nextInterval);
      if (reset) {
        setBalls([]);
        setInningsSummary(null);
      }
    });

    socket.on('chat:new', ({ message }) => {
      if (!message) return;
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message].slice(-80);
      });
    });

    socket.on('leaderboard:update', ({ leaderboard: nextLb }) => {
      if (nextLb) setLeaderboard(nextLb);
    });

    socket.on('predictions:scored', (payload) => {
      setLastScoredEvent(payload);
    });

    loadInitialState().finally(() => {
      if (active) socket.connect();
    });

    return () => {
      active = false;
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      socket.disconnect();
    };
  }, [matchId, loadInitialState, showCatchUpBanner]);

  const toggleConnection = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    if (!simulatedDisconnect && socket.connected) {
      setSimulatedDisconnect(true);
      setCatchUpBanner(null);
      wasDisconnectedRef.current = true;
      socket.disconnect();
    } else {
      socket.connect();
    }
  }, [simulatedDisconnect]);

  return {
    scoreboard,
    balls,
    chatMessages,
    leaderboard,
    lastScoredEvent,
    inningsSummary,
    setInningsSummary,
    intervalMs,
    connected,
    simulatedDisconnect,
    catchUpBanner,
    dismissCatchUpBanner: () => setCatchUpBanner(null),
    toggleConnection,
    wicketAlertsEnabled,
    notificationPermission,
    notificationNotice,
    dismissNotificationNotice: () => setNotificationNotice(''),
    wicketToast,
    dismissWicketToast: () => setWicketToast(null),
    toggleWicketAlerts,
    loading,
    error,
    reload: loadInitialState,
  };
}
