export const DRIVER_HEARTBEAT_INTERVAL_MS = 20000; // 20 seconds
export const DRIVER_HEARTBEAT_TIMEOUT_MS = 120000; // 2 minutes
export const HEARTBEAT_SWEEP_INTERVAL_MS = 15000; // 15 seconds
export const LOCATION_UPDATE_THROTTLE_MS = 2000; // 2 seconds between broadcasts
export const LOCATION_DB_THROTTLE_MS = 200; // 200ms between database updates
export const LOCATION_PRIVACY_JITTER_DEGREES = 0.01; // ~1km privacy jitter

export type DriverHeartbeatMessage = {
  type: 'driver_heartbeat';
};

export type DriverLocationUpdateMessage = {
  type: 'driver_location_update';
  payload: {
    lat: number;
    lng: number;
    heading: number | null;
    speed: number | null;
    accuracy: number | null;
  };
};

export type DriverStatusUpdateMessage = {
  type: 'driver_status_update';
  payload: {
    status: 'offline' | 'open_for_deliveries' | 'actively_driving';
    pickupRadiusMiles?: number;
  };
};

export type ServerAckMessage = {
  type: 'server_ack';
  payload?: {
    message?: string;
    throttled?: boolean;
  };
};

export type ServerErrorMessage = {
  type: 'server_error';
  payload: {
    code: 'THROTTLED' | 'UNAUTHORIZED' | 'INVALID_MESSAGE' | 'INTERNAL_ERROR';
    message: string;
  };
};

export type PresenceSnapshotMessage = {
  type: 'presence_snapshot';
  payload: {
    drivers: Array<{
      driverProfileId: string;
      lat: number;
      lng: number;
      pickupRadiusMiles: number;
      status: 'offline' | 'open_for_deliveries' | 'actively_driving';
      vehicleType?: string;
      firstName?: string;
    }>;
  };
};

export type LocationBroadcastMessage = {
  type: 'location_broadcast';
  payload: {
    driverProfileId: string;
    lat: number;
    lng: number;
    pickupRadiusMiles: number;
    status: 'offline' | 'open_for_deliveries' | 'actively_driving';
    vehicleType?: string;
  };
};

export type StatusBroadcastMessage = {
  type: 'status_broadcast';
  payload: {
    driverProfileId: string;
    status: 'offline' | 'open_for_deliveries' | 'actively_driving';
    pickupRadiusMiles?: number;
  };
};

export type ClientMessage =
  | DriverHeartbeatMessage
  | DriverLocationUpdateMessage
  | DriverStatusUpdateMessage;

export type ServerMessage =
  | ServerAckMessage
  | ServerErrorMessage
  | PresenceSnapshotMessage
  | LocationBroadcastMessage
  | StatusBroadcastMessage;

