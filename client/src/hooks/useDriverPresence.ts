import { useEffect, useRef, useState, useCallback } from 'react';
import type {
  ClientMessage,
  ServerMessage,
  DriverStatusUpdateMessage,
  DriverLocationUpdateMessage,
} from '@shared/realtime';
import { DRIVER_HEARTBEAT_INTERVAL_MS } from '@shared/realtime';

export type DriverStatus = 'offline' | 'open_for_deliveries' | 'actively_driving';

interface UseDriverPresenceOptions {
  driverProfileId: string | undefined;
  enabled?: boolean;
}

interface DriverPresenceState {
  connected: boolean;
  status: DriverStatus;
  pickupRadiusMiles: number;
  error: string | null;
}

interface DriverPresenceActions {
  updateStatus: (status: DriverStatus, pickupRadiusMiles?: number) => void;
  updateLocation: (lat: number, lng: number, heading?: number | null, speed?: number | null, accuracy?: number | null) => void;
  disconnect: () => void;
  reconnect: () => void;
}

export function useDriverPresence(
  options: UseDriverPresenceOptions
): DriverPresenceState & DriverPresenceActions {
  const { driverProfileId, enabled = true } = options;
  
  const wsRef = useRef<WebSocket | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<DriverStatus>('offline');
  const [pickupRadiusMiles, setPickupRadiusMiles] = useState(25);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = useCallback((message: ClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  const startHeartbeat = useCallback(() => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
    }
    
    heartbeatIntervalRef.current = setInterval(() => {
      sendMessage({ type: 'driver_heartbeat' });
    }, DRIVER_HEARTBEAT_INTERVAL_MS);
  }, [sendMessage]);

  const stopHeartbeat = useCallback(() => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = null;
    }
  }, []);

  const updateStatus = useCallback(
    (newStatus: DriverStatus, newPickupRadiusMiles?: number) => {
      const message: DriverStatusUpdateMessage = {
        type: 'driver_status_update',
        payload: {
          status: newStatus,
          pickupRadiusMiles: newPickupRadiusMiles,
        },
      };
      sendMessage(message);
      setStatus(newStatus);
      if (newPickupRadiusMiles !== undefined) {
        setPickupRadiusMiles(newPickupRadiusMiles);
      }
    },
    [sendMessage]
  );

  const updateLocation = useCallback(
    (lat: number, lng: number, heading?: number | null, speed?: number | null, accuracy?: number | null) => {
      const message: DriverLocationUpdateMessage = {
        type: 'driver_location_update',
        payload: {
          lat,
          lng,
          heading: heading ?? null,
          speed: speed ?? null,
          accuracy: accuracy ?? null,
        },
      };
      sendMessage(message);
    },
    [sendMessage]
  );

  const connect = useCallback(() => {
    if (!enabled || !driverProfileId || wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/driver-presence`;
    
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('[DriverPresence] WebSocket connected');
        setConnected(true);
        setError(null);
        startHeartbeat();
      };

      ws.onmessage = (event) => {
        try {
          const message: ServerMessage = JSON.parse(event.data);
          
          switch (message.type) {
            case 'server_ack':
              if (message.payload?.throttled) {
                console.warn('[DriverPresence] Update throttled');
              }
              break;
            case 'server_error':
              console.error('[DriverPresence] Server error:', message.payload.message);
              setError(message.payload.message);
              break;
            case 'presence_snapshot':
              console.log('[DriverPresence] Received presence snapshot');
              const myDriver = message.payload.drivers.find(d => d.driverProfileId === driverProfileId);
              if (myDriver) {
                setStatus(myDriver.status);
                setPickupRadiusMiles(myDriver.pickupRadiusMiles);
              }
              break;
            case 'location_broadcast':
              if (message.payload.driverProfileId === driverProfileId) {
                setStatus(message.payload.status);
                setPickupRadiusMiles(message.payload.pickupRadiusMiles);
              }
              break;
            case 'status_broadcast':
              if (message.payload.driverProfileId === driverProfileId) {
                setStatus(message.payload.status);
                if (message.payload.pickupRadiusMiles !== undefined) {
                  setPickupRadiusMiles(message.payload.pickupRadiusMiles);
                }
              }
              break;
          }
        } catch (err) {
          console.error('[DriverPresence] Failed to parse message:', err);
        }
      };

      ws.onerror = (event) => {
        console.error('[DriverPresence] WebSocket error:', event);
        setError('WebSocket connection error');
      };

      ws.onclose = () => {
        console.log('[DriverPresence] WebSocket disconnected');
        setConnected(false);
        stopHeartbeat();
        
        if (enabled && driverProfileId) {
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, 5000);
        }
      };
    } catch (err) {
      console.error('[DriverPresence] Failed to create WebSocket:', err);
      setError('Failed to connect to server');
    }
  }, [enabled, driverProfileId, startHeartbeat, stopHeartbeat]);

  const disconnect = useCallback(() => {
    stopHeartbeat();
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setConnected(false);
  }, [stopHeartbeat]);

  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return {
    connected,
    status,
    pickupRadiusMiles,
    error,
    updateStatus,
    updateLocation,
    disconnect,
    reconnect: connect,
  };
}

