/**
 * Minimal, zero-dependency MQTT 3.1.1 over WebSocket client.
 * Works identically on iOS Safari, Android WebView, Chrome, and Node.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeRemainingLength(len: number): number[] {
  const bytes: number[] = [];
  let x = len;
  do {
    let encodedByte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) encodedByte |= 128;
    bytes.push(encodedByte);
  } while (x > 0);
  return bytes;
}

function encodeUtf8String(str: string): Uint8Array {
  const utf8 = encoder.encode(str);
  const out = new Uint8Array(2 + utf8.length);
  out[0] = (utf8.length >> 8) & 0xff;
  out[1] = utf8.length & 0xff;
  out.set(utf8, 2);
  return out;
}

function buildPacket(headerByte: number, bodyParts: Uint8Array[]): Uint8Array {
  let bodyLen = 0;
  for (const p of bodyParts) bodyLen += p.length;
  const remLen = encodeRemainingLength(bodyLen);
  const out = new Uint8Array(1 + remLen.length + bodyLen);
  out[0] = headerByte;
  out.set(remLen, 1);
  let offset = 1 + remLen.length;
  for (const p of bodyParts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function buildConnectPacket(clientId: string): Uint8Array {
  const proto = encodeUtf8String('MQTT');
  const flagsAndKeepAlive = new Uint8Array([
    0x04, // Protocol Level 4 (MQTT 3.1.1)
    0x02, // Clean Session
    0x00,
    0x1e, // Keep Alive = 30s
  ]);
  const idBytes = encodeUtf8String(clientId);
  return buildPacket(0x10, [proto, flagsAndKeepAlive, idBytes]);
}

function buildSubscribePacket(packetId: number, topic: string): Uint8Array {
  const idBytes = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const topicBytes = encodeUtf8String(topic);
  const qos = new Uint8Array([0x00]);
  return buildPacket(0x82, [idBytes, topicBytes, qos]);
}

function buildPublishPacket(topic: string, payload: string): Uint8Array {
  const topicBytes = encodeUtf8String(topic);
  const payloadBytes = encoder.encode(payload);
  return buildPacket(0x30, [topicBytes, payloadBytes]);
}

export interface MqttWsOptions {
  urls: string[];
  clientId: string;
  onConnect: () => void;
  onDisconnect?: () => void;
  onResume?: () => void;
  onMessage: (topic: string, payload: string) => void;
  onError: (reason: string) => void;
}

export class MqttWsClient {
  private ws: WebSocket | null = null;
  private urlIndex = 0;
  private packetId = 1;
  private closed = false;
  private connectedOnce = false;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private connackTimer: number | null = null;
  private subscriptions = new Set<string>();
  private rxBuf = new Uint8Array(0);
  private openTimer: number | null = null;
  private opts: MqttWsOptions;
  private onVisibility: (() => void) | null = null;
  private onOnline: (() => void) | null = null;
  private onPageShow: (() => void) | null = null;
  private reconnectAttempts = 0;

  constructor(opts: MqttWsOptions) {
    this.opts = opts;
    const handleWake = () => {
      if (this.closed) return;
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
        if (this.reconnectTimer !== null) {
          window.clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.reconnectAttempts = 0;
        this.openSocket();
      } else if (this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(new Uint8Array([0xc0, 0x00]));
        } catch {
          // ignore
        }
        this.opts.onResume?.();
      }
    };
    if (typeof document !== 'undefined') {
      this.onVisibility = () => {
        if (document.visibilityState === 'visible') {
          handleWake();
        }
      };
      document.addEventListener('visibilitychange', this.onVisibility);
    }
    if (typeof window !== 'undefined') {
      this.onOnline = () => handleWake();
      this.onPageShow = () => handleWake();
      window.addEventListener('online', this.onOnline);
      window.addEventListener('pageshow', this.onPageShow);
    }
    this.openSocket();
  }

  private openSocket() {
    if (this.closed) return;
    const url = this.opts.urls[this.urlIndex % this.opts.urls.length];
    this.rxBuf = new Uint8Array(0);

    try {
      const ws = new WebSocket(url, ['mqtt']);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      this.clearOpenTimer();
      this.openTimer = window.setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          try {
            ws.close();
          } catch {
            // ignore
          }
        }
      }, 5000);

      ws.onopen = () => {
        this.clearOpenTimer();
        if (this.closed) {
          ws.close();
          return;
        }
        // Guard against sockets that open on mobile networks but stall before MQTT CONNACK
        this.clearConnackTimer();
        this.connackTimer = window.setTimeout(() => {
          if (!this.closed && this.ws === ws) {
            try {
              ws.close();
            } catch {
              // ignore
            }
          }
        }, 5000);
        ws.send(buildConnectPacket(this.opts.clientId));
      };

      ws.onmessage = (ev) => {
        if (this.closed) return;
        const chunk =
          ev.data instanceof ArrayBuffer
            ? new Uint8Array(ev.data)
            : new Uint8Array(0);
        if (chunk.length === 0) return;

        // Append to rx buffer
        const merged = new Uint8Array(this.rxBuf.length + chunk.length);
        merged.set(this.rxBuf, 0);
        merged.set(chunk, this.rxBuf.length);
        this.rxBuf = merged;

        this.processRxBuffer();
      };

      ws.onerror = () => {
        this.clearOpenTimer();
      };

      ws.onclose = () => {
        this.clearOpenTimer();
        this.clearConnackTimer();
        this.clearPing();
        if (this.closed) return;

        if (this.connectedOnce) {
          this.opts.onDisconnect?.();
        } else {
          this.urlIndex += 1;
          if (this.urlIndex >= this.opts.urls.length) {
            this.opts.onError('تعذّر الاتصال بخادم الغرف — تأكد من الاتصال بالإنترنت');
            return;
          }
        }
        // Stepped reconnect backoff (1s -> 2s -> 3s -> 4s cap) so transient drops recover fast
        const delayMs = this.connectedOnce
          ? Math.min(4000, 1000 + this.reconnectAttempts * 1000)
          : 1000;
        this.reconnectAttempts += 1;
        this.reconnectTimer = window.setTimeout(() => {
          this.openSocket();
        }, delayMs);
      };
    } catch {
      this.opts.onError('تعذّر الاتصال بخادم الغرف — تأكد من الاتصال بالإنترنت');
    }
  }

  private processRxBuffer() {
    while (this.rxBuf.length >= 2) {
      const type = this.rxBuf[0] >> 4;
      let multiplier = 1;
      let remLen = 0;
      let idx = 1;
      let hasFullLen = false;

      while (idx < this.rxBuf.length && idx <= 4) {
        const b = this.rxBuf[idx++];
        remLen += (b & 0x7f) * multiplier;
        multiplier *= 128;
        if ((b & 0x80) === 0) {
          hasFullLen = true;
          break;
        }
      }

      if (!hasFullLen) return;
      const totalLen = idx + remLen;
      if (this.rxBuf.length < totalLen) return;

      const body = this.rxBuf.subarray(idx, totalLen);
      const flags = this.rxBuf[0] & 0x0f;
      this.rxBuf = this.rxBuf.subarray(totalLen);

      if (type === 2) {
        // CONNACK
        this.clearConnackTimer();
        if (body.length >= 2 && body[1] === 0) {
          this.connectedOnce = true;
          this.reconnectAttempts = 0;
          this.startPing();
          for (const topic of this.subscriptions) {
            this.sendSubscribe(topic);
          }
          this.opts.onConnect();
        } else {
          try {
            this.ws?.close();
          } catch {
            // ignore
          }
        }
      } else if (type === 3) {
        // PUBLISH
        if (body.length >= 2) {
          const topicLen = (body[0] << 8) | body[1];
          const topicStart = 2;
          const topicEnd = topicStart + topicLen;
          const qos = (flags >> 1) & 0x03;
          const payloadStart = qos > 0 ? topicEnd + 2 : topicEnd;
          if (payloadStart <= body.length) {
            const topic = decoder.decode(body.subarray(topicStart, topicEnd));
            const payload = decoder.decode(body.subarray(payloadStart));
            this.opts.onMessage(topic, payload);
          }
        }
      }
    }
  }

  private startPing() {
    this.clearPing();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(new Uint8Array([0xc0, 0x00]));
      }
    }, 20000);
  }

  private clearPing() {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearConnackTimer() {
    if (this.connackTimer !== null) {
      window.clearTimeout(this.connackTimer);
      this.connackTimer = null;
    }
  }

  private sendSubscribe(topic: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const id = this.packetId++;
      if (this.packetId > 65000) this.packetId = 1;
      this.ws.send(buildSubscribePacket(id, topic));
    }
  }

  subscribe(topic: string) {
    this.subscriptions.add(topic);
    this.sendSubscribe(topic);
  }

  publish(topic: string, payload: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(buildPublishPacket(topic, payload));
    }
  }

  private clearOpenTimer() {
    if (this.openTimer !== null) {
      window.clearTimeout(this.openTimer);
      this.openTimer = null;
    }
  }

  forceReconnect() {
    if (this.closed) return;
    this.clearOpenTimer();
    this.clearConnackTimer();
    this.clearPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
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
    this.openSocket();
  }

  destroy() {
    this.closed = true;
    this.clearOpenTimer();
    this.clearConnackTimer();
    this.clearPing();
    if (this.onVisibility && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
      this.onVisibility = null;
    }
    if (this.onOnline && typeof window !== 'undefined') {
      window.removeEventListener('online', this.onOnline);
      this.onOnline = null;
    }
    if (this.onPageShow && typeof window !== 'undefined') {
      window.removeEventListener('pageshow', this.onPageShow);
      this.onPageShow = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(new Uint8Array([0xe0, 0x00]));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
