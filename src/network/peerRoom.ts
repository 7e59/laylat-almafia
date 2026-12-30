import { MqttWsClient } from './mqttWs';
import type { ClientToHostMsg, HostToClientMsg } from './roomProtocol';

const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

const TOPIC_PREFIX = 'laylat-almafia/v2';

export function generateRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function randomClientId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

interface ClientEnvelope {
  from: string;
  msg?: ClientToHostMsg;
  leave?: true;
  heartbeat?: true;
}

export interface HostRoomController {
  roomCode: string;
  sendTo: (peerId: string, msg: HostToClientMsg) => void;
  broadcast: (msg: HostToClientMsg) => void;
  broadcastTv: (msg: HostToClientMsg) => void;
  reconnect: () => void;
  destroy: () => void;
}

export function createHostRoom(callbacks: {
  onOpen: (roomCode: string) => void;
  onClientMessage: (peerId: string, msg: ClientToHostMsg) => void;
  onClientDisconnect: (peerId: string) => void;
  onClientHeartbeat?: (peerId: string) => void;
  onConnectionStateChange?: (connected: boolean) => void;
  onError: (message: string) => void;
}, existingRoomCode?: string): HostRoomController {
  const roomCode = existingRoomCode ? existingRoomCode.replace(/\D/g, '') : generateRoomCode();
  const baseTopic = `${TOPIC_PREFIX}/${roomCode}`;
  const c2hTopic = `${baseTopic}/c2h`;
  const broadcastTopic = `${baseTopic}/broadcast`;
  const tvTopic = `${baseTopic}/tv`;
  let openedOnce = false;
  let hostDestroyed = false;
  let hostPingTimer: number | null = null;
  let openGuardTimer: number | null = window.setTimeout(() => {
    if (!openedOnce && !hostDestroyed) {
      hostDestroyed = true;
      client.destroy();
      callbacks.onError('تعذّر الاتصال — تعذّر فتح الغرفة، تأكد من الاتصال بالإنترنت وحاول مجدداً');
    }
  }, 9500);

  const clearOpenGuard = () => {
    if (openGuardTimer !== null) {
      window.clearTimeout(openGuardTimer);
      openGuardTimer = null;
    }
  };

  const startHostPing = () => {
    if (hostPingTimer !== null) return;
    hostPingTimer = window.setInterval(() => {
      client.publish(broadcastTopic, JSON.stringify({ type: 'host_ping' }));
    }, 5000);
  };

  const stopHostPing = () => {
    if (hostPingTimer !== null) {
      window.clearInterval(hostPingTimer);
      hostPingTimer = null;
    }
  };

  const client = new MqttWsClient({
    urls: MQTT_BROKERS,
    clientId: randomClientId(`mafia_h_${roomCode}`),
    onConnect: () => {
      client.subscribe(c2hTopic);
      client.publish(broadcastTopic, JSON.stringify({ type: 'host_ready' }));
      startHostPing();
      callbacks.onConnectionStateChange?.(true);
      if (!openedOnce) {
        openedOnce = true;
        clearOpenGuard();
        callbacks.onOpen(roomCode);
      }
    },
    onDisconnect: () => {
      callbacks.onConnectionStateChange?.(false);
    },
    onResume: () => {
      client.subscribe(c2hTopic);
      client.publish(broadcastTopic, JSON.stringify({ type: 'host_ready' }));
    },
    onMessage: (_topic, payload) => {
      try {
        const env = JSON.parse(payload) as ClientEnvelope;
        if (!env || typeof env.from !== 'string') return;
        if (env.leave) {
          callbacks.onClientDisconnect(env.from);
          return;
        }
        if (env.heartbeat) {
          callbacks.onClientHeartbeat?.(env.from);
          return;
        }
        if (env.msg && typeof env.msg === 'object' && 'type' in env.msg) {
          callbacks.onClientHeartbeat?.(env.from);
          callbacks.onClientMessage(env.from, env.msg);
        }
      } catch {
        // ignore malformed packets
      }
    },
    onError: (msg) => {
      clearOpenGuard();
      if (!openedOnce && !hostDestroyed) {
        callbacks.onError(msg);
      }
    },
  });

  return {
    roomCode,
    sendTo: (peerId, msg) => {
      client.publish(`${baseTopic}/h2c/${peerId}`, JSON.stringify(msg));
    },
    broadcast: (msg) => {
      client.publish(broadcastTopic, JSON.stringify(msg));
    },
    broadcastTv: (msg) => {
      client.publish(tvTopic, JSON.stringify(msg));
    },
    reconnect: () => {
      client.forceReconnect();
    },
    destroy: () => {
      hostDestroyed = true;
      clearOpenGuard();
      stopHostPing();
      try {
        client.publish(broadcastTopic, JSON.stringify({ type: 'room_closed' }));
      } catch {
        // ignore
      }
      client.destroy();
    },
  };
}

/**
 * Connects a dedicated TV / Projector Display to an existing room using `JOIN_AS_TV`.
 * Never joins as a player, never gets a role, and automatically re-syncs via `FULL_TV_SYNC`.
 */
export function joinRoomAsTv(
  roomCode: string,
  callbacks: {
    onConnected: () => void;
    onMessage: (msg: HostToClientMsg) => void;
    onHostActivity?: () => void;
    onConnectionStateChange?: (connected: boolean) => void;
    onError: (message: string) => void;
  },
  reconnectTvId?: string
): ClientRoomController {
  const cleanCode = roomCode.replace(/\D/g, '');
  const baseTopic = `${TOPIC_PREFIX}/${cleanCode}`;
  const c2hTopic = `${baseTopic}/c2h`;
  const broadcastTopic = `${baseTopic}/broadcast`;
  const tvTopic = `${baseTopic}/tv`;
  const myPeerId = randomClientId('tv');
  const myDirectTopic = `${baseTopic}/h2c/${myPeerId}`;

  let joined = false;
  let destroyed = false;
  const timers: number[] = [];
  let heartbeatInterval: number | null = null;

  const clearAllTimers = () => {
    while (timers.length > 0) {
      const t = timers.pop();
      if (t !== undefined) window.clearTimeout(t);
    }
  };

  const startHeartbeat = () => {
    if (heartbeatInterval !== null) return;
    heartbeatInterval = window.setInterval(() => {
      if (!destroyed && joined) {
        const env: ClientEnvelope = { from: myPeerId, heartbeat: true };
        client.publish(c2hTopic, JSON.stringify(env));
      }
    }, 5000);
  };

  const stopHeartbeat = () => {
    if (heartbeatInterval !== null) {
      window.clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }
  };

  const sendTvJoinPacket = () => {
    if (destroyed) return;
    const env: ClientEnvelope = {
      from: myPeerId,
      msg: {
        type: 'JOIN_AS_TV',
        tvId: reconnectTvId,
      },
    };
    client.publish(c2hTopic, JSON.stringify(env));
  };

  const client = new MqttWsClient({
    urls: MQTT_BROKERS,
    clientId: randomClientId(`mafia_tv_${cleanCode}`),
    onConnect: () => {
      clearAllTimers();
      client.subscribe(broadcastTopic);
      client.subscribe(tvTopic);
      client.subscribe(myDirectTopic);
      callbacks.onConnectionStateChange?.(true);

      if (joined) {
        timers.push(window.setTimeout(sendTvJoinPacket, 250));
      } else {
        for (const delay of [200, 1200, 2600, 4400, 6400, 8200]) {
          timers.push(window.setTimeout(sendTvJoinPacket, delay));
        }
        timers.push(
          window.setTimeout(() => {
            if (!joined && !destroyed) {
              callbacks.onError(
                'تعذّر ربط شاشة العرض — تأكد أن المضيف فتح الغرفة وأن الرمز صحيح'
              );
              client.destroy();
            }
          }, 9500)
        );
      }
    },
    onDisconnect: () => {
      if (!joined) clearAllTimers();
      callbacks.onConnectionStateChange?.(false);
    },
    onResume: () => {
      if (joined && !destroyed) {
        sendTvJoinPacket();
      }
    },
    onMessage: (_topic, payload) => {
      try {
        const parsed = JSON.parse(payload) as
          | HostToClientMsg
          | { type: 'room_closed' }
          | { type: 'host_ready' }
          | { type: 'host_ping' };
        if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) return;

        if (parsed.type === 'host_ping') {
          callbacks.onHostActivity?.();
          return;
        }
        if (parsed.type === 'host_ready') {
          callbacks.onHostActivity?.();
          if (!destroyed) sendTvJoinPacket();
          return;
        }
        if (parsed.type === 'room_closed') {
          callbacks.onError('أغلق المضيف الغرفة');
          return;
        }

        callbacks.onHostActivity?.();

        if (
          parsed.type === 'TV_JOINED' ||
          parsed.type === 'FULL_TV_SYNC' ||
          parsed.type === 'PUBLIC_TV_STATE'
        ) {
          clearAllTimers();
          if (!joined) {
            joined = true;
            startHeartbeat();
            callbacks.onConnected();
          }
          callbacks.onMessage(parsed);
          return;
        }

        // Only forward TV-safe messages (audio sync, reactions, mayor reveal & errors)
        if (
          joined &&
          (parsed.type === 'NARRATOR_PLAY' ||
            parsed.type === 'NARRATOR_STOP' ||
            parsed.type === 'TV_REACTION' ||
            parsed.type === 'MAYOR_REVEALED_EVENT' ||
            parsed.type === 'error')
        ) {
          callbacks.onMessage(parsed);
        }
      } catch {
        // ignore
      }
    },
    onError: (msg) => {
      clearAllTimers();
      callbacks.onError(msg);
    },
  });

  return {
    send: (msg) => {
      const env: ClientEnvelope = { from: myPeerId, msg };
      client.publish(c2hTopic, JSON.stringify(env));
    },
    forceReconnect: () => {
      client.forceReconnect();
    },
    destroy: () => {
      destroyed = true;
      clearAllTimers();
      stopHeartbeat();
      try {
        const env: ClientEnvelope = { from: myPeerId, leave: true };
        client.publish(c2hTopic, JSON.stringify(env));
      } catch {
        // ignore
      }
      client.destroy();
    },
  };
}

export interface ClientRoomController {
  send: (msg: ClientToHostMsg) => void;
  forceReconnect: () => void;
  destroy: () => void;
}

export function joinHostRoom(
  roomCode: string,
  playerName: string,
  callbacks: {
    onConnected: () => void;
    onMessage: (msg: HostToClientMsg) => void;
    onDisconnect: () => void;
    onHostActivity?: () => void;
    onHostGone?: () => void;
    onConnectionStateChange?: (connected: boolean) => void;
    onError: (message: string) => void;
  },
  reconnectPlayerId?: string,
  profileId?: string
): ClientRoomController {
  const cleanCode = roomCode.replace(/\D/g, '');
  const baseTopic = `${TOPIC_PREFIX}/${cleanCode}`;
  const c2hTopic = `${baseTopic}/c2h`;
  const broadcastTopic = `${baseTopic}/broadcast`;
  const myPeerId = randomClientId('p');
  const myDirectTopic = `${baseTopic}/h2c/${myPeerId}`;

  let joined = false;
  let destroyed = false;
  const timers: number[] = [];
  let heartbeatInterval: number | null = null;

  const clearAllTimers = () => {
    while (timers.length > 0) {
      const t = timers.pop();
      if (t !== undefined) window.clearTimeout(t);
    }
  };

  const startHeartbeat = () => {
    if (heartbeatInterval !== null) return;
    heartbeatInterval = window.setInterval(() => {
      if (!destroyed && joined) {
        const env: ClientEnvelope = { from: myPeerId, heartbeat: true };
        client.publish(c2hTopic, JSON.stringify(env));
      }
    }, 5000);
  };

  const stopHeartbeat = () => {
    if (heartbeatInterval !== null) {
      window.clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }
  };

  const sendJoinPacket = () => {
    if (destroyed) return;
    const env: ClientEnvelope = {
      from: myPeerId,
      msg: {
        type: 'join',
        name: playerName.trim() || 'لاعب',
        reconnectPlayerId,
        profileId,
      },
    };
    client.publish(c2hTopic, JSON.stringify(env));
  };

  const client = new MqttWsClient({
    urls: MQTT_BROKERS,
    clientId: randomClientId(`mafia_c_${cleanCode}`),
    onConnect: () => {
      clearAllTimers();
      client.subscribe(broadcastTopic);
      client.subscribe(myDirectTopic);
      callbacks.onConnectionStateChange?.(true);

      clearAllTimers();
      if (joined) {
        // Re-sync after a transient disconnect so we get latest state & private/ghost data
        timers.push(window.setTimeout(sendJoinPacket, 250));
      } else {
        for (const delay of [200, 1200, 2600, 4400, 6400, 8200]) {
          timers.push(window.setTimeout(sendJoinPacket, delay));
        }
        timers.push(
          window.setTimeout(() => {
            if (!joined && !destroyed) {
              callbacks.onError(
                'تعذّر الاتصال — تأكد أن المضيف فتح الغرفة وأن الرمز صحيح'
              );
              client.destroy();
            }
          }, 9500)
        );
      }
    },
    onDisconnect: () => {
      if (!joined) clearAllTimers();
      callbacks.onConnectionStateChange?.(false);
    },
    onResume: () => {
      if (joined && !destroyed) {
        const env: ClientEnvelope = { from: myPeerId, heartbeat: true };
        client.publish(c2hTopic, JSON.stringify(env));
      }
    },
    onMessage: (_topic, payload) => {
      try {
        const parsed = JSON.parse(payload) as
          | HostToClientMsg
          | { type: 'room_closed' }
          | { type: 'host_ready' }
          | { type: 'host_ping' };
        if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) return;

        if (parsed.type === 'host_ping') {
          callbacks.onHostActivity?.();
          return;
        }

        if (parsed.type === 'host_ready') {
          callbacks.onHostActivity?.();
          if (!destroyed) {
            // If host returned from background or reconnected, request FULL_STATE_SYNC!
            sendJoinPacket();
          }
          return;
        }

        if (parsed.type === 'room_closed') {
          if (joined) {
            callbacks.onHostGone?.();
          }
          return;
        }

        callbacks.onHostActivity?.();

        if (parsed.type === 'joined' || parsed.type === 'FULL_STATE_SYNC' || parsed.type === 'error') {
          clearAllTimers();
          if ((parsed.type === 'joined' || parsed.type === 'FULL_STATE_SYNC') && !joined) {
            joined = true;
            startHeartbeat();
            callbacks.onConnected();
          }
          if (parsed.type === 'error' && !joined) {
            callbacks.onConnected();
          }
        }

        if (joined || parsed.type === 'error') {
          callbacks.onMessage(parsed);
        }
      } catch {
        // ignore
      }
    },
    onError: (msg) => {
      clearAllTimers();
      callbacks.onError(msg);
    },
  });

  return {
    send: (msg) => {
      const env: ClientEnvelope = { from: myPeerId, msg };
      client.publish(c2hTopic, JSON.stringify(env));
    },
    forceReconnect: () => {
      client.forceReconnect();
    },
    destroy: () => {
      destroyed = true;
      clearAllTimers();
      stopHeartbeat();
      try {
        const env: ClientEnvelope = { from: myPeerId, leave: true };
        client.publish(c2hTopic, JSON.stringify(env));
      } catch {
        // ignore
      }
      client.destroy();
    },
  };
}

