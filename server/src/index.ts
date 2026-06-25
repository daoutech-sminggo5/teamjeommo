// 단일 상시 가동 서버: Express + Socket.IO.
// 개발 시 클라이언트는 Vite(5173)에서 구동되고 /socket.io 가 이 서버(3001)로 프록시된다.
// 프로덕션에서는 빌드된 client/dist 를 이 서버가 직접 서빙한다.
import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type { ClientToServer, ServerToClient } from './protocol';
import { GameServer } from './gameServer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;

const app = express();
const httpServer = createServer(app);
const io = new Server<ClientToServer, ServerToClient>(httpServer, {
  cors: { origin: true },
});

const game = new GameServer(io);
io.on('connection', (socket) => game.register(socket));

app.get('/healthz', (_req, res) => res.json({ ok: true }));

// 프로덕션: 빌드된 클라이언트 정적 파일 서빙 (SPA fallback 포함)
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
} else {
  app.get('/', (_req, res) =>
    res.send(
      'teamjeommo 서버 실행 중 (개발 모드). 클라이언트는 Vite 개발 서버(http://localhost:5173)에서 여세요.'
    )
  );
}

httpServer.listen(PORT, () => {
  console.log(`[teamjeommo] 서버가 :${PORT} 에서 실행 중입니다.`);
});
