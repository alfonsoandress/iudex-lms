import { Client } from "pg";
import { getServerEnv } from "@/lib/env/server";
import { parseTutoringNotifyPayload } from "./sse-events";
import {
  TUTORING_PG_CHANNEL,
  type TutoringNotifyPayload,
} from "./tutoring-service";

export type TutoringEventListener = (payload: TutoringNotifyPayload) => void;
export type Unsubscribe = () => Promise<void>;

const SAFE_CHANNEL_RE = /^[a-z_][a-z0-9_]{0,62}$/;
const MAX_RECONNECT_DELAY_MS = 30_000;

/**
 * Fans out PostgreSQL NOTIFY events to every SSE subscriber of this Node process
 * through a single dedicated LISTEN connection, opened lazily on the first
 * subscriber and released when the last one disconnects.
 */
export class TutoringNotificationHub {
  private client: Client | null = null;
  private connecting: Promise<void> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private readonly listeners = new Set<TutoringEventListener>();

  constructor(
    private readonly connectionString: string,
    private readonly channel: string = TUTORING_PG_CHANNEL,
  ) {
    // LISTEN does not accept bind parameters, so the identifier is whitelisted instead.
    if (!SAFE_CHANNEL_RE.test(channel)) {
      throw new Error(`Invalid PostgreSQL channel name: ${channel}`);
    }
  }

  get subscriberCount(): number {
    return this.listeners.size;
  }

  get isListening(): boolean {
    return this.client !== null;
  }

  /**
   * Registers a listener and resolves once the LISTEN connection is ready.
   * The returned function is idempotent and safe to call from abort handlers.
   */
  async subscribe(listener: TutoringEventListener): Promise<Unsubscribe> {
    this.listeners.add(listener);

    try {
      await this.ensureConnected();
    } catch (error: unknown) {
      this.listeners.delete(listener);
      throw error;
    }

    let active = true;
    return async () => {
      if (!active) {
        return;
      }
      active = false;
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        await this.disconnect();
      }
    };
  }

  /**
   * Closes the LISTEN connection and drops every subscriber.
   */
  async shutdown(): Promise<void> {
    this.listeners.clear();
    await this.disconnect();
  }

  private async ensureConnected(): Promise<void> {
    if (this.client) {
      return;
    }
    if (!this.connecting) {
      this.connecting = this.connect().finally(() => {
        this.connecting = null;
      });
    }
    await this.connecting;
  }

  private async connect(): Promise<void> {
    const client = new Client({ connectionString: this.connectionString });
    client.on("notification", (message) => {
      if (message.channel === this.channel) {
        this.dispatch(message.payload);
      }
    });
    client.on("error", () => this.handleConnectionLoss(client));
    client.on("end", () => this.handleConnectionLoss(client));

    try {
      await client.connect();
      await client.query(`LISTEN ${this.channel}`);
    } catch (error: unknown) {
      await client.end().catch(() => undefined);
      throw error;
    }

    this.client = client;
    this.reconnectAttempt = 0;
  }

  private async disconnect(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const client = this.client;
    this.client = null;
    if (!client) {
      return;
    }

    await client.query(`UNLISTEN ${this.channel}`).catch(() => undefined);
    await client.end().catch(() => undefined);
  }

  private dispatch(rawPayload: string | undefined): void {
    const payload = parseTutoringNotifyPayload(rawPayload);
    if (!payload) {
      return;
    }

    for (const listener of [...this.listeners]) {
      try {
        listener(payload);
      } catch {
        // A failing subscriber must never break delivery to the others.
      }
    }
  }

  private handleConnectionLoss(client: Client): void {
    if (this.client !== client) {
      return;
    }
    this.client = null;
    client.end().catch(() => undefined);
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    if (this.reconnectTimer || this.listeners.size === 0) {
      return;
    }
    const delay = Math.min(
      MAX_RECONNECT_DELAY_MS,
      1_000 * 2 ** this.reconnectAttempt,
    );
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.listeners.size > 0) {
        this.ensureConnected().catch(() => this.scheduleRetry());
      }
    }, delay);
  }
}

const globalForHub = globalThis as unknown as {
  iudexTutoringHub?: TutoringNotificationHub;
};

/**
 * Returns the process-wide tutoring hub, surviving Next.js dev hot reloads.
 */
export function getTutoringNotificationHub(): TutoringNotificationHub {
  if (!globalForHub.iudexTutoringHub) {
    const { DATABASE_URL } = getServerEnv();
    globalForHub.iudexTutoringHub = new TutoringNotificationHub(DATABASE_URL);
  }
  return globalForHub.iudexTutoringHub;
}
