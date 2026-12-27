import Peer, { type DataConnection } from 'peerjs';
import type { ClientToHostMsg, HostToClientMsg } from './roomProtocol';

const PEER_PREFIX = 'laylat-almafia-room-';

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

  const peer = new Peer(peerId, {
    debug: 0,
  });

  peer.on('open', () => {
    callbacks.onOpen(roomCode);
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
  const peer = new Peer({ debug: 0 });
  let conn: DataConnection | null = null;

  peer.on('open', () => {
    conn = peer.connect(roomCodeToPeerId(roomCode), { reliable: true });

    conn.on('open', () => {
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
      callbacks.onDisconnect();
    });

    conn.on('error', () => {
      callbacks.onError('فشل الاتصال بالغرفة — تأكد من صحة الرمز');
    });
  });

  peer.on('error', () => {
    callbacks.onError('لم يتم العثور على الغرفة — تأكد من الرمز والاتصال بالإنترنت');
  });

  return {
    send: (msg) => {
      if (conn && conn.open) {
        conn.send(msg);
      }
    },
    destroy: () => {
      conn?.close();
      peer.destroy();
    },
  };
}
