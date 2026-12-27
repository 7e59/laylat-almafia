import Peer, { type DataConnection } from 'peerjs';
import type { ClientToHostMsg, HostToClientMsg } from './roomProtocol';

const PEER_PREFIX = 'laylat-almafia-room-';

const PEER_CONFIG = {
  debug: 0,
  pingInterval: 5000,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' },
    ],
  },
};

export function generateRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function roomCodeToPeerId(code: string): string {
  return `${PEER_PREFIX}${code.replace(/\D/g, '')}`;
}

export interface HostRoomController {
  roomCode: string;
  sendTo: (peerId: string, msg: HostToClientMsg) => void;
  broadcast: (msg: HostToClientMsg) => void;
  destroy: () => void;
}

export function createHostRoom(callbacks: {
  onOpen: (roomCode: string) => void;
  onClientMessage: (peerId: string, msg: ClientToHostMsg) => void;
  onClientDisconnect: (peerId: string) => void;
  onError: (message: string) => void;
}): HostRoomController {
  const roomCode = generateRoomCode();
  const peerId = roomCodeToPeerId(roomCode);
  const connections = new Map<string, DataConnection>();
  let destroyed = false;
  let openedOnce = false;

  const peer = new Peer(peerId, PEER_CONFIG);

  const tryReconnectHost = () => {
    if (!destroyed && peer.disconnected && !peer.destroyed) {
      try {
        peer.reconnect();
      } catch {
        // ignore
      }
    }
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      tryReconnectHost();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  peer.on('open', () => {
    if (!openedOnce) {
      openedOnce = true;
      callbacks.onOpen(roomCode);
    }
  });

  peer.on('disconnected', () => {
    if (!destroyed) {
      window.setTimeout(tryReconnectHost, 1200);
    }
  });

  peer.on('connection', (conn) => {
    connections.set(conn.peer, conn);

    conn.on('data', (data) => {
      if (data && typeof data === 'object' && 'type' in data) {
        callbacks.onClientMessage(conn.peer, data as ClientToHostMsg);
      }
    });

    conn.on('close', () => {
      connections.delete(conn.peer);
      callbacks.onClientDisconnect(conn.peer);
    });
  });

  peer.on('error', (err) => {
    if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
      window.setTimeout(tryReconnectHost, 1500);
      if (openedOnce) return;
    }
    callbacks.onError(
      err.type === 'unavailable-id'
        ? 'رمز الغرفة مستخدم حالياً، حاول إنشاء غرفة جديدة'
        : 'تعذّر فتح الغرفة — تأكد من الاتصال بالشبكة'
    );
  });

  return {
    roomCode,
    sendTo: (id, msg) => {
      const conn = connections.get(id);
      if (conn && conn.open) {
        conn.send(msg);
      }
    },
    broadcast: (msg) => {
      for (const conn of connections.values()) {
        if (conn.open) {
          conn.send(msg);
        }
      }
    },
    destroy: () => {
      destroyed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      for (const conn of connections.values()) {
        conn.close();
      }
      connections.clear();
      peer.destroy();
    },
  };
}

export interface ClientRoomController {
  send: (msg: ClientToHostMsg) => void;
  destroy: () => void;
}

export function joinHostRoom(
  roomCode: string,
  playerName: string,
  callbacks: {
    onConnected: () => void;
    onMessage: (msg: HostToClientMsg) => void;
    onDisconnect: () => void;
    onError: (message: string) => void;
  },
  reconnectPlayerId?: string
): ClientRoomController {
  const peer = new Peer(PEER_CONFIG);
  let conn: DataConnection | null = null;
  let connected = false;
  let destroyed = false;

  const connectTimeout = window.setTimeout(() => {
    if (!connected && !destroyed) {
      callbacks.onError(
        'انتهت مهلة الاتصال بالغرفة — تأكد أن شاشة المضيف مفتوحة وأن الإنترنت متصل'
      );
      peer.destroy();
    }
  }, 12000);

  peer.on('open', () => {
    conn = peer.connect(roomCodeToPeerId(roomCode), { reliable: true });

    conn.on('open', () => {
      connected = true;
      window.clearTimeout(connectTimeout);
      callbacks.onConnected();
      conn?.send({
        type: 'join',
        name: playerName.trim() || 'لاعب',
        reconnectPlayerId,
      });
    });

    conn.on('data', (data) => {
      if (data && typeof data === 'object' && 'type' in data) {
        callbacks.onMessage(data as HostToClientMsg);
      }
    });

    conn.on('close', () => {
      window.clearTimeout(connectTimeout);
      callbacks.onDisconnect();
    });

    conn.on('error', () => {
      window.clearTimeout(connectTimeout);
      callbacks.onError('فشل الاتصال بالغرفة — تأكد من صحة الرمز');
    });
  });

  peer.on('error', (err) => {
    window.clearTimeout(connectTimeout);
    if (err.type === 'peer-unavailable') {
      callbacks.onError(
        'لم يتم العثور على الغرفة — تأكد أن المضيف ما زال داخل الغرفة وأن الرمز صحيح'
      );
    } else {
      callbacks.onError('تعذّر الاتصال بخادم الغرف — تأكد من الاتصال بالإنترنت');
    }
  });

  return {
    send: (msg) => {
      if (conn && conn.open) {
        conn.send(msg);
      }
    },
    destroy: () => {
      destroyed = true;
      window.clearTimeout(connectTimeout);
      conn?.close();
      peer.destroy();
    },
  };
}
