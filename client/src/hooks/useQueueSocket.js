import { useEffect, useRef } from 'react';
import { getSocket } from '../api/socket';

/**
 * Subscribes to real-time `queue:updated` events for a single queue room.
 * Automatically leaves the room and removes listeners on unmount or queueId change.
 */
export function useQueueSocket(queueId, onUpdate) {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (!queueId) return undefined;

    const socket = getSocket();
    if (!socket.connected) {
      socket.connect();
    }

    const handleQueueUpdated = (payload) => {
      if (payload?.queue?.id === queueId) {
        onUpdateRef.current?.(payload);
      }
    };

    const joinRoom = () => {
      socket.emit('queue:join', { queueId });
    };

    socket.on('queue:updated', handleQueueUpdated);
    socket.on('connect', joinRoom);

    if (socket.connected) {
      joinRoom();
    }

    return () => {
      socket.off('queue:updated', handleQueueUpdated);
      socket.off('connect', joinRoom);
      if (socket.connected) {
        socket.emit('queue:leave', { queueId });
      }
    };
  }, [queueId]);
}
