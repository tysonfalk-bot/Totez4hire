import WebSocket, { WebSocketServer } from "ws";
import type { Server } from "http";
import type { RequestHandler } from "express";
import { storage } from "./storage";
import { randomUUID } from "crypto";
import {
  DRIVER_HEARTBEAT_TIMEOUT_MS,
  HEARTBEAT_SWEEP_INTERVAL_MS,
  LOCATION_UPDATE_THROTTLE_MS,
  LOCATION_DB_THROTTLE_MS,
  LOCATION_PRIVACY_JITTER_DEGREES,
  type ClientMessage,
  type ServerMessage,
} from "@shared/realtime";

interface SocketContext {
  ws: WebSocket;
  userId: string | null;
  driverProfileId?: string;
  isDriver: boolean;
  isAnonymousWatcher: boolean;
  opaqueIdMap: Map<string, string>;
  lastHeartbeatMs: number;
  lastLocationBroadcastMs: number;
  lastLocationDbUpdateMs: number;
}

class DriverPresenceHub {
  private drivers: Map<string, Set<SocketContext>> = new Map();
  private watchers: Set<SocketContext> = new Set();
  private sweepInterval?: NodeJS.Timeout;

  constructor() {
    this.startHeartbeatSweep();
  }

  async addConnection(ws: WebSocket, userId: string | null): Promise<void> {
    const now = Date.now();
    
    const driverProfile = userId ? await storage.getDriverProfile(userId) : null;
    
    const context: SocketContext = {
      ws,
      userId,
      driverProfileId: driverProfile?.id,
      isDriver: !!driverProfile,
      isAnonymousWatcher: !userId,
      opaqueIdMap: new Map(),
      lastHeartbeatMs: now,
      lastLocationBroadcastMs: 0,
      lastLocationDbUpdateMs: 0,
    };

    if (context.isDriver && context.driverProfileId) {
      if (!this.drivers.has(context.driverProfileId)) {
        this.drivers.set(context.driverProfileId, new Set());
      }
      this.drivers.get(context.driverProfileId)!.add(context);
      
      console.log(`Driver ${context.driverProfileId} connected (userId: ${userId})`);
      
      await this.sendPresenceSnapshot(context);
    } else {
      this.watchers.add(context);
      console.log(`Watcher connected (userId: ${userId || 'anonymous'}, sessionId: ${context.opaqueIdMap.size})`);
      
      await this.sendPresenceSnapshot(context);
    }

    this.setupMessageHandlers(context);
  }

  removeConnection(context: SocketContext): void {
    if (context.isDriver && context.driverProfileId) {
      const driverSockets = this.drivers.get(context.driverProfileId);
      if (driverSockets) {
        driverSockets.delete(context);
        if (driverSockets.size === 0) {
          this.drivers.delete(context.driverProfileId);
          
          storage.updateDriverStatus(context.driverProfileId, {
            status: "offline",
          }).catch(err => console.error('Error updating driver status on disconnect:', err));
          
          this.broadcastStatusUpdate(context.driverProfileId, "offline");
        }
      }
      console.log(`Driver ${context.driverProfileId} disconnected`);
    } else {
      this.watchers.delete(context);
      console.log(`Watcher ${context.userId || 'anonymous'} disconnected`);
    }
  }

  private getOpaqueId(context: SocketContext, driverProfileId: string): string {
    if (context.isDriver) {
      return driverProfileId;
    }
    
    if (!context.opaqueIdMap.has(driverProfileId)) {
      context.opaqueIdMap.set(driverProfileId, randomUUID());
    }
    return context.opaqueIdMap.get(driverProfileId)!;
  }

  private setupMessageHandlers(context: SocketContext): void {
    context.ws.on("message", async (data: WebSocket.Data) => {
      try {
        const message = JSON.parse(data.toString()) as ClientMessage;
        
        switch (message.type) {
          case "driver_heartbeat":
            this.handleDriverHeartbeat(context);
            break;
            
          case "driver_location_update":
            if (context.isDriver && context.driverProfileId) {
              await this.handleLocationUpdate(context, message.payload);
            } else {
              this.sendError(context, "UNAUTHORIZED", "Only drivers can send location updates");
            }
            break;
            
          case "driver_status_update":
            if (context.isDriver && context.driverProfileId) {
              await this.handleStatusUpdate(context, message.payload);
            } else {
              this.sendError(context, "UNAUTHORIZED", "Only drivers can update status");
            }
            break;
            
          default:
            this.sendError(context, "INVALID_MESSAGE", "Unknown message type");
        }
      } catch (error) {
        console.error("Error handling WebSocket message:", error);
        this.sendError(context, "INVALID_MESSAGE", "Failed to parse message");
      }
    });

    context.ws.on("close", () => {
      this.removeConnection(context);
    });

    context.ws.on("error", (error) => {
      console.error("WebSocket error:", error);
      this.removeConnection(context);
    });
  }

  private handleDriverHeartbeat(context: SocketContext): void {
    context.lastHeartbeatMs = Date.now();
    this.sendAck(context);
  }

  private async handleLocationUpdate(
    context: SocketContext,
    payload: { lat: number; lng: number; heading: number | null; speed: number | null; accuracy: number | null }
  ): Promise<void> {
    const now = Date.now();
    
    const timeSinceLastBroadcast = now - context.lastLocationBroadcastMs;
    if (timeSinceLastBroadcast < LOCATION_UPDATE_THROTTLE_MS) {
      this.sendError(context, "THROTTLED", `Please wait ${LOCATION_UPDATE_THROTTLE_MS}ms between location updates`);
      return;
    }

    const timeSinceLastDbUpdate = now - context.lastLocationDbUpdateMs;
    const shouldUpdateDb = timeSinceLastDbUpdate >= LOCATION_DB_THROTTLE_MS;

    if (shouldUpdateDb && context.driverProfileId) {
      try {
        await storage.updateDriverLocation(context.driverProfileId, {
          driverProfileId: context.driverProfileId,
          latitude: payload.lat,
          longitude: payload.lng,
          heading: payload.heading,
          speed: payload.speed,
          accuracy: payload.accuracy,
        });
        context.lastLocationDbUpdateMs = now;
      } catch (error) {
        console.error("Error updating driver location in database:", error);
      }
    }

    context.lastLocationBroadcastMs = now;
    context.lastHeartbeatMs = now;
    
    await this.broadcastLocationUpdate(context.driverProfileId!, payload);
    
    this.sendAck(context, { throttled: !shouldUpdateDb });
  }

  private async handleStatusUpdate(
    context: SocketContext,
    payload: { status: 'offline' | 'open_for_deliveries' | 'actively_driving'; pickupRadiusMiles?: number }
  ): Promise<void> {
    if (!context.driverProfileId) return;

    try {
      await storage.updateDriverStatus(context.driverProfileId, {
        status: payload.status,
        pickupRadiusMiles: payload.pickupRadiusMiles,
      });

      this.broadcastStatusUpdate(context.driverProfileId, payload.status, payload.pickupRadiusMiles);
      
      this.sendAck(context);
    } catch (error) {
      console.error("Error updating driver status:", error);
      this.sendError(context, "INTERNAL_ERROR", "Failed to update status");
    }
  }

  private async sendPresenceSnapshot(context: SocketContext): Promise<void> {
    try {
      const availableDrivers = await storage.listAvailableDrivers({});
      
      const obfuscatedDrivers = availableDrivers.map(driver => {
        const baseData = {
          driverProfileId: this.getOpaqueId(context, driver.driverProfileId),
          lat: driver.latitude + (Math.random() - 0.5) * LOCATION_PRIVACY_JITTER_DEGREES * 2,
          lng: driver.longitude + (Math.random() - 0.5) * LOCATION_PRIVACY_JITTER_DEGREES * 2,
          pickupRadiusMiles: driver.pickupRadiusMiles || 25,
          status: driver.status as 'offline' | 'open_for_deliveries' | 'actively_driving',
          vehicleType: driver.vehicleType ?? undefined,
        };
        
        if (context.isDriver) {
          return {
            ...baseData,
            firstName: driver.firstName ?? undefined,
          };
        }
        
        return baseData;
      });

      const message: ServerMessage = {
        type: "presence_snapshot",
        payload: {
          drivers: obfuscatedDrivers,
        },
      };

      this.send(context, message);
    } catch (error) {
      console.error("Error sending presence snapshot:", error);
    }
  }

  private async broadcastLocationUpdate(
    driverProfileId: string,
    payload: { lat: number; lng: number; heading: number | null; speed: number | null; accuracy: number | null }
  ): Promise<void> {
    try {
      const driverProfile = await storage.getDriverProfileById(driverProfileId);
      if (!driverProfile) return;

      const obfuscatedLat = payload.lat + (Math.random() - 0.5) * LOCATION_PRIVACY_JITTER_DEGREES * 2;
      const obfuscatedLng = payload.lng + (Math.random() - 0.5) * LOCATION_PRIVACY_JITTER_DEGREES * 2;

      this.watchers.forEach(watcher => {
        const watcherMessage: ServerMessage = {
          type: "location_broadcast",
          payload: {
            driverProfileId: this.getOpaqueId(watcher, driverProfileId),
            lat: obfuscatedLat,
            lng: obfuscatedLng,
            pickupRadiusMiles: driverProfile.defaultPickupRadiusMiles || 25,
            status: driverProfile.defaultStatus || "offline",
          },
        };
        this.send(watcher, watcherMessage);
      });

      const driverSockets = this.drivers.get(driverProfileId);
      if (driverSockets) {
        driverSockets.forEach(driverSocket => {
          const driverMessage: ServerMessage = {
            type: "location_broadcast",
            payload: {
              driverProfileId,
              lat: obfuscatedLat,
              lng: obfuscatedLng,
              pickupRadiusMiles: driverProfile.defaultPickupRadiusMiles || 25,
              status: driverProfile.defaultStatus || "offline",
            },
          };
          this.send(driverSocket, driverMessage);
        });
      }
    } catch (error) {
      console.error("Error broadcasting location update:", error);
    }
  }

  private broadcastStatusUpdate(
    driverProfileId: string,
    status: 'offline' | 'open_for_deliveries' | 'actively_driving',
    pickupRadiusMiles?: number
  ): void {
    this.watchers.forEach(watcher => {
      const watcherMessage: ServerMessage = {
        type: "status_broadcast",
        payload: {
          driverProfileId: this.getOpaqueId(watcher, driverProfileId),
          status,
          pickupRadiusMiles,
        },
      };
      this.send(watcher, watcherMessage);
    });

    const driverSockets = this.drivers.get(driverProfileId);
    if (driverSockets) {
      driverSockets.forEach(driverSocket => {
        const driverMessage: ServerMessage = {
          type: "status_broadcast",
          payload: {
            driverProfileId,
            status,
            pickupRadiusMiles,
          },
        };
        this.send(driverSocket, driverMessage);
      });
    }
  }

  private send(context: SocketContext, message: ServerMessage): void {
    if (context.ws.readyState === WebSocket.OPEN) {
      context.ws.send(JSON.stringify(message));
    }
  }

  private sendAck(context: SocketContext, payload?: { message?: string; throttled?: boolean }): void {
    const message: ServerMessage = {
      type: "server_ack",
      payload,
    };
    this.send(context, message);
  }

  private sendError(context: SocketContext, code: 'THROTTLED' | 'UNAUTHORIZED' | 'INVALID_MESSAGE' | 'INTERNAL_ERROR', message: string): void {
    const errorMessage: ServerMessage = {
      type: "server_error",
      payload: {
        code,
        message,
      },
    };
    this.send(context, errorMessage);
  }

  private startHeartbeatSweep(): void {
    this.sweepInterval = setInterval(() => {
      const now = Date.now();
      
      this.drivers.forEach((sockets, driverProfileId) => {
        sockets.forEach(context => {
          const timeSinceLastHeartbeat = now - context.lastHeartbeatMs;
          
          if (timeSinceLastHeartbeat > DRIVER_HEARTBEAT_TIMEOUT_MS) {
            console.log(`Driver ${driverProfileId} heartbeat timeout, closing connection`);
            context.ws.close();
            this.removeConnection(context);
          } else if (context.ws.readyState === WebSocket.OPEN) {
            context.ws.ping();
          }
        });
      });

      this.watchers.forEach(context => {
        const timeSinceLastHeartbeat = now - context.lastHeartbeatMs;
        
        if (timeSinceLastHeartbeat > DRIVER_HEARTBEAT_TIMEOUT_MS) {
          console.log(`Watcher ${context.userId} heartbeat timeout, closing connection`);
          context.ws.close();
          this.removeConnection(context);
        } else if (context.ws.readyState === WebSocket.OPEN) {
          context.ws.ping();
        }
      });
    }, HEARTBEAT_SWEEP_INTERVAL_MS);
  }

  destroy(): void {
    if (this.sweepInterval) {
      clearInterval(this.sweepInterval);
    }
    
    this.drivers.forEach(sockets => {
      sockets.forEach(context => context.ws.close());
    });
    
    this.watchers.forEach(context => context.ws.close());
    
    this.drivers.clear();
    this.watchers.clear();
  }
}

export function setupDriverPresenceWs(httpServer: Server, sessionMiddleware: RequestHandler): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });
  const hub = new DriverPresenceHub();

  httpServer.on("upgrade", (request, socket, head) => {
    const pathname = new URL(request.url || "", `http://${request.headers.host}`).pathname;
    
    // Leave other upgrade requests (e.g. Vite HMR in development) to their own handlers.
    if (pathname !== "/ws/driver-presence") {
      return;
    }

    sessionMiddleware(request as any, {} as any, () => {
      const session = (request as any).session;
      const userId = session?.userId || null;

      console.log(`WebSocket connection: ${userId ? `authenticated user ${userId}` : 'anonymous watcher'}`);

      wss.handleUpgrade(request, socket, head, (ws) => {
        hub.addConnection(ws, userId).catch(err => {
          console.error("Error adding WebSocket connection:", err);
          ws.close();
        });
      });
    });
  });

  process.on("SIGTERM", () => {
    hub.destroy();
    wss.close();
  });

  return wss;
}

