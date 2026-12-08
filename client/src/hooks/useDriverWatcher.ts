import { useEffect, useRef, useState, useCallback } from 'react';
import type { ServerMessage, PresenceSnapshotMessage } from '@shared/realtime';

export interface AvailableDriver {
  driverProfileId: string;
  lat: number;
  lng: number;
  pickupRadiusMiles: number;
  status: 'offline' | 'open_for_deliveries' | 'actively_driving';
  vehicleType?: string;
}

interface UseDriverWatcherOptions {
  enabled?: boolean;
}

interface DriverWatcherState {
  connected: boolean;
  drivers: Map<string, AvailableDriver>;
  error: string | null;
}

interface DriverWatcherActions {
  disconnect: () => void;
  reconnect: () => void;
}

export function useDriverWatcher(
  options: UseDriverWatcherOptions = {}
): DriverWatcherState & DriverWatcherActions {
  const { enabled = true } = options;
  
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [connected, setConnected] = useState(false);
  const [drivers, setDrivers] = useState<Map<string, AvailableDriver>>(new Map());
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(() => {
    if (!enabled || wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/driver-presence`;
    
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('[DriverWatcher] WebSocket connected');
        setConnected(true);
        setError(null);
      };

      ws.onmessage = (event) => {
        try {
          const message: ServerMessage = JSON.parse(event.data);
          
          switch (message.type) {
            case 'server_ack':
              break;
            case 'server_error':
              console.error('[DriverWatcher] Server error:', message.payload.message);
              setError(message.payload.message);
              break;
            case 'presence_snapshot':
              console.log('[DriverWatcher] Received presence snapshot', message.payload.drivers.length, 'drivers');
              setDrivers(new Map(
                message.payload.drivers
                  .filter(d => d.status !== 'offline')
                  .map(d => [d.driverProfileId, d])
              ));
              break;
            case 'location_broadcast':
              if (message.payload.status !== 'offline') {
                setDrivers(prev => {
                  const next = new Map(prev);
                  next.set(message.payload.driverProfileId, {
                    driverProfileId: message.payload.driverProfileId,
                    lat: message.payload.lat,
                    lng: message.payload.lng,
                    pickupRadiusMiles: message.payload.pickupRadiusMiles,
                    status: message.payload.status,
                    vehicleType: message.payload.vehicleType,
                  });
                  return next;
                });
              } else {
                setDrivers(prev => {
                  const next = new Map(prev);
                  next.delete(message.payload.driverProfileId);
                  return next;
                });
              }
              break;
            case 'status_broadcast':
              if (message.payload.status !== 'offline') {
                setDrivers(prev => {
                  const current = prev.get(message.payload.driverProfileId);
                  if (current) {
                    const next = new Map(prev);
                    next.set(message.payload.driverProfileId, {
                      ...current,
                      status: message.payload.status,
                      pickupRadiusMiles: message.payload.pickupRadiusMiles ?? current.pickupRadiusMiles,
                    });
                    return next;
                  }
                  return prev;
                });
              } else {
                setDrivers(prev => {
                  const next = new Map(prev);
                  next.delete(message.payload.driverProfileId);
                  return next;
                });
              }
              break;
          }
        } catch (err) {
          console.error('[DriverWatcher] Failed to parse message:', err);
        }
      };

      ws.onerror = (event) => {
        console.error('[DriverWatcher] WebSocket error:', event);
        setError('WebSocket connection error');
      };

      ws.onclose = () => {
        console.log('[DriverWatcher] WebSocket disconnected');
        setConnected(false);
        
        if (enabled) {
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, 5000);
        }
      };
    } catch (err) {
      console.error('[DriverWatcher] Failed to create WebSocket:', err);
      setError('Failed to connect to server');
    }
  }, [enabled]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setConnected(false);
    setDrivers(new Map());
  }, []);

  useEffect(() => {
    connect();
    
    // REST API fallback: fetch drivers only when WebSocket is not connected
    const fetchDrivers = async () => {
      // Only fetch if WebSocket is not connected
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        return;
      }
      
      try {
        const res = await fetch('/api/drivers/presence');
        if (res.ok) {
          const data = await res.json();
          const driverMap = new Map(
            data
              .filter((d: any) => d.status !== 'offline')
              .map((d: any) => [
                d.driverProfileId,
                {
                  driverProfileId: d.driverProfileId,
                  lat: d.location.latitude,
                  lng: d.location.longitude,
                  pickupRadiusMiles: d.pickupRadiusMiles,
                  status: d.status,
                  vehicleType: d.vehicle?.vehicleType,
                }
              ])
          );
          setDrivers(driverMap as Map<string, AvailableDriver>);
          console.log('[DriverWatcher] REST fallback fetched', data.length, 'drivers');
        }
      } catch (err) {
        console.error('[DriverWatcher] Failed to fetch drivers from REST API:', err);
      }
    };
    
    // Initial fetch after a short delay to let WebSocket connect first
    const initialFetch = setTimeout(() => {
      fetchDrivers();
    }, 500);
    
    // Fallback polling every 10 seconds if WebSocket is not connected
    const pollInterval = setInterval(() => {
      fetchDrivers();
    }, 10000);
    
    return () => {
      disconnect();
      clearTimeout(initialFetch);
      clearInterval(pollInterval);
    };
  }, [connect, disconnect]);

  return {
    connected,
    drivers,
    error,
    disconnect,
    reconnect: connect,
  };
}

