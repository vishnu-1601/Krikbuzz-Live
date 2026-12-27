import { Server } from 'socket.io';
import { WebSocketServer, WebSocket } from 'ws';
import { supabaseAdmin } from '../db/supabaseClient.js';

/**
 * Configures both Socket.IO and raw WebSocket (/ws?matchId=<id>&since=<seq>)
 * with room management and race-free ordered replay -> live handoff.
 */
export function createSocketHub(httpServer, clientOrigin, dbClient = supabaseAdmin) {
  const io = new Server(httpServer, {
    cors: {
      origin: clientOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Track Socket.IO clients currently replaying so live deliveries during DB fetch are buffered in order
  const replayingBuffers = new Map();

  // Raw WebSocket (/ws) state: matchId -> Set<wsClient>
  const wsMatchClients = new Map();
  // Track /ws clients currently replaying: wsClient -> Array<payload>
  const wsReplayingBuffers = new Map();

  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      if (url.pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request, url);
        });
      }
      // Other upgrade paths (e.g. /socket.io/) are handled by Socket.IO's own upgrade listener
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws, _request, url) => {
    const matchId = url.searchParams.get('matchId') || 'demo';
    const sinceRaw = url.searchParams.get('since');
    const since = Number.isFinite(Number(sinceRaw)) ? Number(sinceRaw) : 0;

    if (!wsMatchClients.has(matchId)) {
      wsMatchClients.set(matchId, new Set());
    }
    wsMatchClients.get(matchId).add(ws);

    // Buffer live balls while querying missed balls from DB
    const buffer = [];
    wsReplayingBuffers.set(ws, buffer);

    const cleanup = () => {
      wsReplayingBuffers.delete(ws);
      const set = wsMatchClients.get(matchId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) wsMatchClients.delete(matchId);
      }
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);

    try {
      const { data: missedBalls, error } = await dbClient
        .from('balls')
        .select('*')
        .eq('match_id', matchId)
        .gt('seq', since)
        .order('seq', { ascending: true })
        .limit(500);

      if (ws.readyState !== WebSocket.OPEN) {
        cleanup();
        return;
      }

      if (error) {
        ws.send(JSON.stringify({ type: 'error', error: 'Failed to replay missed balls' }));
      } else {
        const replayed = missedBalls || [];
        let maxReplayedSeq = since;

        for (const ball of replayed) {
          if (ws.readyState !== WebSocket.OPEN) break;
          ws.send(JSON.stringify({ type: 'ball', seq: ball.seq, ball }));
          if (ball.seq > maxReplayedSeq) maxReplayedSeq = ball.seq;
        }

        // Flush buffered live deliveries in ascending seq order without duplicates
        buffer.sort((a, b) => a.ball.seq - b.ball.seq);
        for (const item of buffer) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (item.ball.seq > maxReplayedSeq) {
            ws.send(
              JSON.stringify({
                type: 'ball',
                seq: item.ball.seq,
                ball: item.ball,
                scoreboard: item.scoreboard,
              })
            );
            maxReplayedSeq = item.ball.seq;
          }
        }
      }
    } catch (err) {
      console.error('[ws] replay error:', err);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'error', error: 'Replay error' }));
      }
    } finally {
      wsReplayingBuffers.delete(ws);
    }
  });

  io.on('connection', (socket) => {
    socket.on('match:join', async ({ matchId = 'demo', last_seq = 0 } = {}) => {
      const room = `match:${matchId}`;
      const lastSeqNum = Number.isFinite(Number(last_seq)) ? Number(last_seq) : 0;

      // Start buffering live balls for this socket while we query missed balls
      const buffer = [];
      replayingBuffers.set(socket.id, buffer);
      await socket.join(room);

      try {
        const { data: missedBalls, error } = await dbClient
          .from('balls')
          .select('*')
          .eq('match_id', matchId)
          .gt('seq', lastSeqNum)
          .order('seq', { ascending: true })
          .limit(300);

        if (error) {
          socket.emit('match:error', { error: 'Failed to replay missed balls' });
        } else {
          const replayed = missedBalls || [];
          const maxReplayedSeq = replayed.length
            ? replayed[replayed.length - 1].seq
            : lastSeqNum;

          if (replayed.length > 0) {
            socket.emit('match:replay', { matchId, balls: replayed });
          }

          // Flush any live balls that arrived during the DB query without duplicates
          for (const item of buffer) {
            if (item.ball.seq > maxReplayedSeq) {
              socket.emit('ball:new', item);
            }
          }
        }
      } catch (err) {
        console.error('[socket] match:join replay error:', err);
        socket.emit('match:error', { error: 'Replay error' });
      } finally {
        replayingBuffers.delete(socket.id);
      }
    });

    socket.on('disconnect', () => {
      replayingBuffers.delete(socket.id);
    });
  });

  function broadcastWs(matchId, eventObj) {
    const clients = wsMatchClients.get(matchId);
    if (!clients || clients.size === 0) return;
    const raw = JSON.stringify(eventObj);
    for (const ws of clients) {
      if (ws.readyState === WebSocket.OPEN && !wsReplayingBuffers.has(ws)) {
        ws.send(raw);
      }
    }
  }

  function emitBallNew(matchId, payload) {
    // 1. Socket.IO room fan-out
    const room = `match:${matchId}`;
    const roomSockets = io.sockets.adapter.rooms.get(room);
    if (roomSockets) {
      for (const socketId of roomSockets) {
        const buffer = replayingBuffers.get(socketId);
        if (buffer) {
          buffer.push(payload);
        } else {
          io.to(socketId).emit('ball:new', payload);
        }
      }
    }

    // 2. Raw WebSocket (/ws) fan-out
    const wsClients = wsMatchClients.get(matchId);
    if (wsClients && wsClients.size > 0) {
      const serialized = JSON.stringify({
        type: 'ball',
        seq: payload.ball.seq,
        ball: payload.ball,
        scoreboard: payload.scoreboard,
      });
      for (const ws of wsClients) {
        const buffer = wsReplayingBuffers.get(ws);
        if (buffer) {
          buffer.push(payload);
        } else if (ws.readyState === WebSocket.OPEN) {
          ws.send(serialized);
        }
      }
    }
  }

  return {
    io,
    wss,
    emitBallNew,
    emitBallCommentary: (matchId, payload) => {
      io.to(`match:${matchId}`).emit('ball:commentary', payload);
      broadcastWs(matchId, { type: 'commentary', ...payload });
    },
    emitPredictionsScored: (matchId, payload) => {
      io.to(`match:${matchId}`).emit('predictions:scored', payload);
      broadcastWs(matchId, { type: 'predictions_scored', ...payload });
    },
    emitLeaderboardUpdate: (matchId, payload) => {
      io.to(`match:${matchId}`).emit('leaderboard:update', payload);
      broadcastWs(matchId, { type: 'leaderboard_update', ...payload });
    },
    emitChatNew: (matchId, payload) => {
      io.to(`match:${matchId}`).emit('chat:new', payload);
      broadcastWs(matchId, { type: 'chat', ...payload });
    },
    emitMatchState: (matchId, payload) => {
      io.to(`match:${matchId}`).emit('match:state', payload);
      broadcastWs(matchId, { type: 'match_state', ...payload });
    },
    emitInningsSummary: (matchId, payload) => {
      io.to(`match:${matchId}`).emit('innings:summary', payload);
      broadcastWs(matchId, { type: 'innings_summary', ...payload });
    },
  };
}
