import {
  broadcastCloudLiveSync,
  subscribeToCloudLiveSync
} from './supabaseStorageService';
import { subscribeToFirestorePortalConfig } from './firestoreSyncService';

export type LiveSyncScope =
  | 'config'
  | 'applicants'
  | 'versions'
  | 'wa'
  | 'staff'
  | 'all';

export interface LiveSyncEvent {
  scope: LiveSyncScope;
  revision?: number;
  updatedAt?: string;
  source: 'websocket' | 'sse' | 'broadcast_channel' | 'supabase' | 'firestore' | 'reconnect';
  detail?: Record<string, any>;
}

type LiveSyncListener = (event: LiveSyncEvent) => void;

const BROADCAST_CHANNEL_NAME = 'psb-trubus-iman-live-sync';

class CrossDeviceRealtimeSyncManager {
  private listeners = new Set<LiveSyncListener>();
  private ws: WebSocket | null = null;
  private sse: EventSource | null = null;
  private channel: BroadcastChannel | null = null;
  private supabaseUnsub: (() => void) | null = null;
  private firestoreConfigUnsub: (() => void) | null = null;

  private started = false;
  private wsEverOpened = false;
  private wsConsecutiveFailures = 0;
  private hasCompletedInitialHello = false;
  private lastSeenRevision = 0;

  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private serverlessFallbackTimer: number | null = null;
  private reconnectAttempt = 0;

  private handleOnline = () => {
    this.reconnectAttempt = 0;
    if (this.started) {
      this.connectWebSocket();
      this.emit({ scope: 'all', source: 'reconnect' });
    }
  };

  private handleVisibilityOrFocus = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    if (!this.started) return;
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
      this.connectWebSocket();
    }
    void this.checkServerRevisionOnce();
  };

  public updateKnownRevision(revision?: number) {
    if (typeof revision === 'number' && Number.isFinite(revision) && revision > this.lastSeenRevision) {
      this.lastSeenRevision = revision;
    }
  }

  public subscribe(listener: LiveSyncListener): () => void {
    this.listeners.add(listener);
    if (!this.started) {
      this.start();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.stop();
      }
    };
  }

  public notifyLocalMutation(scope: LiveSyncScope, detail?: Record<string, any>) {
    if (typeof window === 'undefined') return;
    const payload = {
      scope,
      updatedAt: new Date().toISOString(),
      detail
    };
    try {
      this.channel?.postMessage(payload);
    } catch {
      // ignore BroadcastChannel error
    }
    if (scope === 'config' || scope === 'applicants' || scope === 'versions') {
      void broadcastCloudLiveSync(scope);
    } else if (scope === 'all' || scope === 'wa') {
      void broadcastCloudLiveSync('config');
      void broadcastCloudLiveSync('applicants');
    }
  }

  private emit(event: LiveSyncEvent) {
    if (typeof event.revision === 'number' && event.revision > this.lastSeenRevision) {
      this.lastSeenRevision = event.revision;
    }
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  private start() {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    // 1. Multi-tab sync on the same device
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        this.channel.onmessage = (msg) => {
          const scope = (msg?.data?.scope || 'all') as LiveSyncScope;
          this.emit({
            scope,
            updatedAt: msg?.data?.updatedAt,
            source: 'broadcast_channel',
            detail: msg?.data?.detail
          });
        };
      } catch {
        this.channel = null;
      }
    }

    // 2. Supabase Realtime broadcast (if VITE_SUPABASE_* configured)
    this.supabaseUnsub = subscribeToCloudLiveSync((eventType) => {
      this.emit({
        scope: eventType,
        source: 'supabase'
      });
    });

    // 2b. Firebase Firestore live listener for portal_config/main across ALL devices & hosts
    try {
      this.firestoreConfigUnsub = subscribeToFirestorePortalConfig((cfgPartial) => {
        this.emit({
          scope: 'config',
          updatedAt: cfgPartial.updatedAt,
          source: 'firestore'
        });
      });
    } catch {
      this.firestoreConfigUnsub = null;
    }

    // 3. Browser lifecycle listeners
    window.addEventListener('online', this.handleOnline);
    window.addEventListener('focus', this.handleVisibilityOrFocus);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityOrFocus);
    }

    // 4. Primary Cross-Device Real-Time WebSocket connection
    this.connectWebSocket();
  }

  private stop() {
    this.started = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.serverlessFallbackTimer !== null) {
      window.clearInterval(this.serverlessFallbackTimer);
      this.serverlessFallbackTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.sse) {
      try {
        this.sse.close();
      } catch {
        // ignore
      }
      this.sse = null;
    }
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // ignore
      }
      this.channel = null;
    }
    if (this.supabaseUnsub) {
      this.supabaseUnsub();
      this.supabaseUnsub = null;
    }
    if (this.firestoreConfigUnsub) {
      this.firestoreConfigUnsub();
      this.firestoreConfigUnsub = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('focus', this.handleVisibilityOrFocus);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityOrFocus);
    }
  }

  private connectWebSocket() {
    if (!this.started || typeof window === 'undefined') return;
    if (typeof WebSocket === 'undefined') {
      this.connectSseFallback();
      return;
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/psb-live`;

    try {
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        if (!this.started || this.ws !== socket) return;
        this.wsEverOpened = true;
        this.wsConsecutiveFailures = 0;
        this.reconnectAttempt = 0;

        // Close fallback transports if WebSocket succeeded
        if (this.sse) {
          try {
            this.sse.close();
          } catch {
            // ignore
          }
          this.sse = null;
        }
        if (this.serverlessFallbackTimer !== null) {
          window.clearInterval(this.serverlessFallbackTimer);
          this.serverlessFallbackTimer = null;
        }

        if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            try {
              socket.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // ignore
            }
          }
        }, 20_000);
      };

      socket.onmessage = (msgEvent) => {
        try {
          const data = JSON.parse(String(msgEvent.data || '{}'));
          if (data?.type === 'psb:hello') {
            const incomingRev = Number(data.revision || 0);
            const shouldResync =
              this.hasCompletedInitialHello &&
              incomingRev > 0 &&
              incomingRev !== this.lastSeenRevision;
            if (incomingRev > this.lastSeenRevision) {
              this.lastSeenRevision = incomingRev;
            }
            this.hasCompletedInitialHello = true;
            if (shouldResync) {
              this.emit({
                scope: 'all',
                revision: incomingRev,
                updatedAt: data.updatedAt,
                source: 'reconnect'
              });
            }
            return;
          }
          if (data?.type === 'psb:sync') {
            const incomingRev = Number(data.revision || 0);
            if (incomingRev > 0 && incomingRev <= this.lastSeenRevision) {
              return;
            }
            this.emit({
              scope: (data.scope || 'all') as LiveSyncScope,
              revision: incomingRev || undefined,
              updatedAt: data.updatedAt,
              source: 'websocket',
              detail: data
            });
          }
        } catch {
          // ignore invalid JSON frame
        }
      };

      socket.onerror = () => {
        // handled cleanly on close
      };

      socket.onclose = () => {
        if (this.ws === socket) {
          this.ws = null;
        }
        if (this.pingTimer !== null) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        if (!this.started) return;

        if (!this.wsEverOpened) {
          this.wsConsecutiveFailures += 1;
          if (this.wsConsecutiveFailures >= 2) {
            // Hosted on serverless edge (e.g. Vercel) without persistent WS — use SSE + status check
            this.connectSseFallback();
            return;
          }
        }
        this.scheduleWebSocketReconnect();
      };
    } catch {
      this.connectSseFallback();
    }
  }

  private scheduleWebSocketReconnect() {
    if (!this.started || this.reconnectTimer !== null) return;
    const delayMs = Math.min(1000 * Math.pow(2, this.reconnectAttempt), 15_000);
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.started && navigator.onLine !== false) {
        this.connectWebSocket();
      }
    }, delayMs);
  }

  private connectSseFallback() {
    if (!this.started || typeof window === 'undefined' || this.sse) return;
    if (typeof EventSource === 'undefined') {
      this.startServerlessFallbackLoop();
      return;
    }

    try {
      const es = new EventSource('/api/live/events');
      this.sse = es;

      es.addEventListener('psb_hello', (ev: any) => {
        try {
          const data = JSON.parse(String(ev.data || '{}'));
          const rev = Number(data.revision || 0);
          if (this.hasCompletedInitialHello && rev > this.lastSeenRevision) {
            this.emit({ scope: 'all', revision: rev, source: 'reconnect' });
          } else if (rev > this.lastSeenRevision) {
            this.lastSeenRevision = rev;
          }
          this.hasCompletedInitialHello = true;
        } catch {
          // ignore
        }
      });

      es.addEventListener('psb_sync', (ev: any) => {
        try {
          const data = JSON.parse(String(ev.data || '{}'));
          const rev = Number(data.revision || 0);
          if (rev > 0 && rev <= this.lastSeenRevision) return;
          this.emit({
            scope: (data.scope || 'all') as LiveSyncScope,
            revision: rev || undefined,
            updatedAt: data.updatedAt,
            source: 'sse',
            detail: data
          });
        } catch {
          // ignore
        }
      });

      es.onerror = () => {
        es.close();
        if (this.sse === es) {
          this.sse = null;
        }
        this.startServerlessFallbackLoop();
      };
    } catch {
      this.startServerlessFallbackLoop();
    }
  }

  private startServerlessFallbackLoop() {
    if (!this.started || this.serverlessFallbackTimer !== null || typeof window === 'undefined') return;
    this.serverlessFallbackTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (navigator.onLine === false) return;
      void this.checkServerRevisionOnce();
    }, 6_000);
  }

  private async checkServerRevisionOnce() {
    try {
      const resp = await fetch('/api/live/status', {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (!resp.ok) return;
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;
      const data = await resp.json();
      const rev = Number(data?.revision || 0);
      if (rev > 0) {
        if (this.lastSeenRevision > 0 && rev > this.lastSeenRevision) {
          this.emit({
            scope: (data.lastSyncScope || 'all') as LiveSyncScope,
            revision: rev,
            updatedAt: data.lastSyncAt,
            source: 'reconnect',
            detail: data
          });
        } else {
          this.lastSeenRevision = Math.max(this.lastSeenRevision, rev);
        }
      }
    } catch {
      // ignore offline probe error
    }
  }
}

export const realtimeSyncManager = new CrossDeviceRealtimeSyncManager();

export function subscribeToRealtimeSync(listener: LiveSyncListener): () => void {
  return realtimeSyncManager.subscribe(listener);
}

export function notifyLocalRealtimeMutation(
  scope: LiveSyncScope,
  detail?: Record<string, any>
): void {
  realtimeSyncManager.notifyLocalMutation(scope, detail);
}

export function updateKnownLiveRevision(revision?: number): void {
  realtimeSyncManager.updateKnownRevision(revision);
}
