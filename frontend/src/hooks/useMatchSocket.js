import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Reconnecting WebSocket hook for /ws?matchId=<id>&since=<lastSeq>.
 * Guarantees missed balls are replayed in order on reconnect without duplicates.
 */
export function useMatchSocket({
  matchId,
  initialSince = 0,
  onBall,
  onCommentary,
  onScorecard,
  onChat,
  onPredictionScored,
  onInningsSummary,
  onMatchReset,
}) {
  const [status, setStatus] = useState('connecting'); // connecting | live | reconnecting | offline
  const [replayedCount, setReplayedCount] = useState(0);
  const lastSeqRef = useRef(initialSince);
  const wsRef = useRef(null);
  const retryRef = useRef(0);
  const timerRef = useRef(null);
  const unmountedRef = useRef(false);

  // Keep latest callbacks in refs so socket doesn't reconnect on every render
  const handlersRef = useRef({});
  handlersRef.current = {
    onBall,
    onCommentary,
    onScorecard,
    onChat,
    onPredictionScored,
    onInningsSummary,
    onMatchReset,
  };

  const syncLastSeq = useCallback((seq) => {
    if (typeof seq === 'number' && seq > lastSeqRef.current) {
      lastSeqRef.current = seq;
    }
  }, []);

  const resetLastSeq = useCallback(() => {
    lastSeqRef.current = 0;
  }, []);

  useEffect(() => {
    if (!matchId) return;
    unmountedRef.current = false;

    const connect = () => {
      if (unmountedRef.current) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const since = lastSeqRef.current || 0;
      const url = `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(
        matchId
      )}&since=${since}`;

      setStatus(retryRef.current > 0 ? 'reconnecting' : 'connecting');

      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        retryRef.current = 0;
        setStatus('live');
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        const h = handlersRef.current;
        switch (msg.type) {
          case 'ball':
            if (msg.seq > lastSeqRef.current) {
              lastSeqRef.current = msg.seq;
            }
            h.onBall?.(msg);
            break;
          case 'commentary':
            h.onCommentary?.(msg);
            break;
          case 'scorecard':
            if (msg.scorecard?.lastSeq > lastSeqRef.current) {
              lastSeqRef.current = msg.scorecard.lastSeq;
            }
            h.onScorecard?.(msg.scorecard);
            break;
          case 'chat':
            h.onChat?.(msg);
            break;
          case 'prediction_scored':
            h.onPredictionScored?.(msg);
            break;
          case 'innings_summary':
            h.onInningsSummary?.(msg.summary);
            break;
          case 'match_reset':
            lastSeqRef.current = 0;
            h.onMatchReset?.(msg);
            break;
          case 'replay_complete':
            if (msg.replayedCount > 0) {
              setReplayedCount(msg.replayedCount);
              setTimeout(() => setReplayedCount(0), 4000);
            }
            if (msg.lastSeq > lastSeqRef.current) {
              lastSeqRef.current = msg.lastSeq;
            }
            break;
          default:
            break;
        }
      };

      ws.onclose = () => {
        if (unmountedRef.current) return;
        const delay = Math.min(1000 * Math.pow(1.6, retryRef.current), 8000);
        retryRef.current += 1;
        setStatus(navigator.onLine ? 'reconnecting' : 'offline');
        timerRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    const handleOnline = () => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) {
        clearTimeout(timerRef.current);
        connect();
      }
    };
    const handleOffline = () => setStatus('offline');

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      unmountedRef.current = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearTimeout(timerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [matchId]);

  return { status, replayedCount, lastSeqRef, syncLastSeq, resetLastSeq };
}
