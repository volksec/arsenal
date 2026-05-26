import { useEffect, useRef } from 'react';

const TOKEN_KEY = 'pa::auth::token';

function getWsUrl() {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(TOKEN_KEY);
  const query = token ? `?token=${encodeURIComponent(token)}` : '';
  if (window.location.port === '5173') {
    return `ws://localhost:5000/ws${query}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws${query}`;
}

/**
 * useWebSocket(onMessage)
 * Connects to the backend WebSocket, sends a ping every 30s,
 * reconnects after 3s on disconnect, and calls onMessage(parsedMsg)
 * on every received message. Cleans up on unmount.
 */
export function useWebSocket(onMessage) {
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const pingTimerRef = useRef(null);
  const onMessageRef = useRef(onMessage);
  const unmountedRef = useRef(false);

  // Keep the callback ref fresh without restarting the effect
  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    unmountedRef.current = false;

    function connect() {
      if (unmountedRef.current) return;

      const url = getWsUrl();
      if (!url) return;

      let ws;
      try {
        ws = new WebSocket(url);
      } catch (e) {
        scheduleReconnect();
        return;
      }

      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        // Start ping interval
        pingTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 30000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'pong') return; // ignore pong
          onMessageRef.current(data);
        } catch (_) {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        // onerror is always followed by onclose, handle there
      };

      ws.onclose = () => {
        clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
        wsRef.current = null;
        if (!unmountedRef.current) {
          scheduleReconnect();
        }
      };
    }

    function scheduleReconnect() {
      if (unmountedRef.current) return;
      reconnectTimerRef.current = setTimeout(() => {
        if (!unmountedRef.current) {
          connect();
        }
      }, 3000);
    }

    connect();

    return () => {
      unmountedRef.current = true;
      clearTimeout(reconnectTimerRef.current);
      clearInterval(pingTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []); // intentionally empty — stable effect
}
