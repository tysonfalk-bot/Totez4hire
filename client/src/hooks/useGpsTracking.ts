import { useState, useEffect, useRef, useCallback } from 'react';

export type GpsPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

interface GpsPosition {
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  accuracy: number | null;
  timestamp: number;
}

interface UseGpsTrackingOptions {
  enabled?: boolean;
  highAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
  onLocationUpdate?: (position: GpsPosition) => void;
}

interface GpsTrackingState {
  permission: GpsPermissionState;
  position: GpsPosition | null;
  error: string | null;
  tracking: boolean;
}

interface GpsTrackingActions {
  requestPermission: () => Promise<void>;
  startTracking: () => void;
  stopTracking: () => void;
}

export function useGpsTracking(
  options: UseGpsTrackingOptions = {}
): GpsTrackingState & GpsTrackingActions {
  const {
    enabled = false,
    highAccuracy = true,
    timeout = 10000,
    maximumAge = 0,
    onLocationUpdate,
  } = options;

  const [permission, setPermission] = useState<GpsPermissionState>('prompt');
  const [position, setPosition] = useState<GpsPosition | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tracking, setTracking] = useState(false);
  
  const watchIdRef = useRef<number | null>(null);

  const checkPermission = useCallback(async () => {
    if (!('geolocation' in navigator)) {
      setPermission('unsupported');
      setError('Geolocation is not supported by your browser');
      return;
    }

    if ('permissions' in navigator) {
      try {
        const result = await navigator.permissions.query({ name: 'geolocation' });
        setPermission(result.state as GpsPermissionState);
        
        result.addEventListener('change', () => {
          setPermission(result.state as GpsPermissionState);
        });
      } catch (err) {
        console.warn('Permissions API not fully supported, using fallback');
        setPermission('prompt');
      }
    }
  }, []);

  const requestPermission = useCallback(async () => {
    if (permission === 'unsupported') {
      setError('Geolocation is not supported by your browser');
      return;
    }

    return new Promise<void>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setPermission('granted');
          setError(null);
          const gpsPos: GpsPosition = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            heading: pos.coords.heading ?? null,
            speed: pos.coords.speed ?? null,
            accuracy: pos.coords.accuracy ?? null,
            timestamp: pos.timestamp,
          };
          setPosition(gpsPos);
          resolve();
        },
        (err) => {
          setPermission('denied');
          setError(err.message);
          reject(err);
        },
        {
          enableHighAccuracy: highAccuracy,
          timeout,
          maximumAge,
        }
      );
    });
  }, [permission, highAccuracy, timeout, maximumAge]);

  const startTracking = useCallback(() => {
    if (permission !== 'granted' || tracking) {
      return;
    }

    if (!('geolocation' in navigator)) {
      setError('Geolocation is not supported');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const gpsPos: GpsPosition = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          heading: pos.coords.heading ?? null,
          speed: pos.coords.speed ?? null,
          accuracy: pos.coords.accuracy ?? null,
          timestamp: pos.timestamp,
        };
        setPosition(gpsPos);
        setError(null);
        onLocationUpdate?.(gpsPos);
      },
      (err) => {
        console.error('GPS tracking error:', err);
        setError(err.message);
      },
      {
        enableHighAccuracy: highAccuracy,
        timeout,
        maximumAge,
      }
    );

    watchIdRef.current = watchId;
    setTracking(true);
  }, [permission, tracking, highAccuracy, timeout, maximumAge, onLocationUpdate]);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setTracking(false);
  }, []);

  useEffect(() => {
    checkPermission();
  }, [checkPermission]);

  useEffect(() => {
    if (enabled && permission === 'granted' && !tracking) {
      startTracking();
    } else if (!enabled && tracking) {
      stopTracking();
    }
  }, [enabled, permission, tracking, startTracking, stopTracking]);

  useEffect(() => {
    return () => {
      stopTracking();
    };
  }, [stopTracking]);

  return {
    permission,
    position,
    error,
    tracking,
    requestPermission,
    startTracking,
    stopTracking,
  };
}

