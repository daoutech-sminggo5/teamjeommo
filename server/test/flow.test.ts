// 게임 전체 플로우 통합 테스트 (실제 Socket.IO 서버 + 클라이언트).
// 60초 타이머 대신 "연결된 전원 제출 시 조기 종료" 경로로 빠르게 검증한다.
// 실행: npx tsx test/flow.test.ts
import { createServer, type Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { io as ioc, type Socket as ClientSocket } from 'socket.io-client';
import { AddressInfo } from 'node:net';
import { GameServer } from '../src/gameServer';
import type { ClientToServer, ServerToClient, RoomState } from '../src/protocol';

let httpServer: HttpServer;
let port = 0;
let failures = 0;
let passes = 0;

function assert(cond: boolean, msg: string): void {
  if (cond) {
    passes++;
    console.log(`  ✓ ${msg}`);
  } else {
    failures++;
    console.error(`  ✗ FAIL: ${msg}`);
  }
}

function startServer(): Promise<void> {
  return new Promise((resolve) => {
    httpServer = createServer();
    const io = new Server<ClientToServer, ServerToClient>(httpServer);
    const game = new GameServer(io);
    io.on('connection', (s) => game.register(s));
    httpServer.listen(0, () => {
      port = (httpServer.address() as AddressInfo).port;
      resolve();
    });
  });
}

interface Client {
  sock: ClientSocket<ServerToClient, ClientToServer>;
  state: RoomState | null;
  notices: string[];
}

function connect(): Promise<Client> {
  return new Promise((resolve) => {
    const sock: ClientSocket<ServerToClient, ClientToServer> = ioc(`http://localhost:${port}`, {
      transports: ['websocket'],
      forceNew: true,
    });
    const client: Client = { sock, state: null, notices: [] };
    sock.on('roomState', (s) => (client.state = s));
    sock.on('notice', (n) => client.notices.push(n.message));
    sock.on('connect', () => resolve(client));
  });
}

function createRoom(c: Client, name: string, maxMembers: number): Promise<string> {
  return new Promise((resolve, reject) => {
    c.sock.emit('createRoom', { name, maxMembers }, (r) => {
      if (r.ok && r.roomCode) resolve(r.roomCode);
      else reject(new Error(r.error));
    });
  });
}

function joinRoom(c: Client, code: string, name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    c.sock.emit('joinRoom', { code, name }, (r) => {
      if (r.ok) resolve();
      else reject(new Error(r.error));
    });
  });
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 단계가 기대 phase 가 될 때까지 대기 */
async function waitPhase(c: Client, phase: string, timeout = 6000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (c.state?.phase === phase) return;
    await wait(20);
  }
  throw new Error(`timeout waiting for phase=${phase} (현재=${c.state?.phase})`);
}

async function pick(c: Client, item: string): Promise<void> {
  c.sock.emit('selectItem', { item });
  await wait(30);
  c.sock.emit('submit');
  await wait(30);
}

async function abstain(c: Client): Promise<void> {
  c.sock.emit('abstain');
  await wait(30);
}

async function main(): Promise<void> {
  await startServer();

  // ===== 시나리오 1: 정상 플로우 (건의 → 투표 → 단독 1등 결과) =====
  console.log('\n[시나리오 1] 정상 플로우 — 단독 1등');
  {
    const host = await connect();
    const code = await createRoom(host, '방장', 6);
    const b = await connect();
    const cc = await connect();
    await joinRoom(b, code, '비비');
    await joinRoom(cc, code, '씨씨');
    await wait(50);
    assert(host.state?.members.length === 3, '대기방에 3명이 모임');
    assert(host.state?.isHost === true, '생성자는 방장');
    assert(b.state?.isHost === false && cc.state?.isHost === false, '참가자는 방장 아님');

    host.sock.emit('startGame');
    await waitPhase(host, 'starting', 1000);
    assert(host.state?.phase === 'starting' && host.state?.phaseEndsAt !== null, '시작 → 카운트다운(starting) 단계 진입 + 종료시각 동기화');
    await waitPhase(host, 'suggest');
    assert(true, '카운트다운 후 건의함 단계 진입');

    // 후보 2개 이상 (초밥 2, 마라탕 1) → 조기 종료
    await pick(host, '초밥');
    await pick(b, '초밥');
    await pick(cc, '마라탕');
    await waitPhase(host, 'vote');
    const cand = host.state?.candidates ?? [];
    assert(cand.length === 2 && cand.includes('초밥') && cand.includes('마라탕'), '후보 = [마라탕, 초밥] 중복 제거');
    assert(JSON.stringify(cand) === JSON.stringify([...cand].sort((x, y) => x.localeCompare(y, 'ko'))), '후보 가나다순 정렬');

    // 투표: 초밥 2, 마라탕 1 → 초밥 단독 1등
    await pick(host, '초밥');
    await pick(b, '초밥');
    await pick(cc, '마라탕');
    await waitPhase(host, 'result');
    assert(host.state?.result?.winner === '초밥', `결과 winner=초밥 (실제=${host.state?.result?.winner})`);
    assert(host.state?.result?.votes === 2, `초밥 2표 (실제=${host.state?.result?.votes})`);
    assert(b.state?.result?.winner === '초밥' && cc.state?.result?.winner === '초밥', '모든 참가자가 동일 결과 수신');

    // 메인으로 복귀 → 방 정리
    host.sock.emit('returnToMain');
    b.sock.emit('returnToMain');
    cc.sock.emit('returnToMain');
    await wait(50);
    host.sock.disconnect();
    b.sock.disconnect();
    cc.sock.disconnect();
  }

  // ===== 시나리오 2: 후보 2개 미만 → 대기방 복귀 =====
  console.log('\n[시나리오 2] 후보 2개 미만 → 대기방 복귀 + 알림');
  {
    const host = await connect();
    const code = await createRoom(host, '방장', 4);
    const b = await connect();
    await joinRoom(b, code, '비비');
    await wait(50);
    host.sock.emit('startGame');
    await waitPhase(host, 'suggest');
    // 둘 다 같은 메뉴 → 후보 1개
    await pick(host, '치킨');
    await pick(b, '치킨');
    await waitPhase(host, 'waiting');
    assert(true, '후보 부족 시 대기방(waiting)으로 복귀');
    assert(host.notices.some((n) => n.includes('2개 미만')), '후보 부족 알림 수신');
    host.sock.disconnect();
    b.sock.disconnect();
  }

  // ===== 시나리오 3: 동점 → 재투표 → 결과 =====
  console.log('\n[시나리오 3] 동점 → 동점 후보 재투표 → 결과');
  {
    const host = await connect();
    const code = await createRoom(host, '방장', 4);
    const b = await connect();
    await joinRoom(b, code, '비비');
    await wait(50);
    host.sock.emit('startGame');
    await waitPhase(host, 'suggest');
    await pick(host, '돈까스');
    await pick(b, '국밥');
    await waitPhase(host, 'vote');
    assert((host.state?.candidates.length ?? 0) === 2, '후보 2개');

    // 1라운드: 각자 다른 후보 → 1:1 동점
    await pick(host, '돈까스');
    await pick(b, '국밥');
    await wait(120); // 동점 처리 후 재투표 시작 대기
    assert(host.notices.some((n) => n.includes('동점')), '동점 알림 수신');
    assert(host.state?.phase === 'vote', '동점 후 다시 vote 단계');

    // 2라운드: 둘 다 돈까스 → 단독 결과
    await pick(host, '돈까스');
    await pick(b, '돈까스');
    await waitPhase(host, 'result');
    assert(host.state?.result?.winner === '돈까스', `재투표 결과=돈까스 (실제=${host.state?.result?.winner})`);
    host.sock.disconnect();
    b.sock.disconnect();
  }

  // ===== 시나리오 4: 방장 이탈 → 위임, 잘못된 코드 =====
  console.log('\n[시나리오 4] 방장 이탈 위임 + 잘못된 코드');
  {
    const host = await connect();
    const code = await createRoom(host, '방장', 4);
    const b = await connect();
    const cc = await connect();
    await joinRoom(b, code, '비비');
    await joinRoom(cc, code, '씨씨');
    await wait(50);
    host.sock.disconnect(); // 방장 이탈
    await wait(150);
    const someoneHost = b.state?.isHost === true || cc.state?.isHost === true;
    assert(someoneHost, '방장 이탈 시 남은 참가자에게 위임됨');

    const x = await connect();
    let err = '';
    await new Promise<void>((res) => {
      x.sock.emit('joinRoom', { code: 'ZZZZZZ', name: '엑스' }, (r) => {
        err = r.error ?? '';
        res();
      });
    });
    assert(err.includes('유효하지 않은'), `잘못된 코드 거부 (msg=${err})`);
    b.sock.disconnect();
    cc.sock.disconnect();
    x.sock.disconnect();
  }

  // ===== 시나리오 5: 끊김 후 재접속 시 상태 유지 =====
  console.log('\n[시나리오 5] 재접속(rejoin) — 상태 유지');
  {
    const host = await connect();
    const code = await createRoom(host, '방장', 4);
    const b = await connect();
    await joinRoom(b, code, '비비');
    await wait(50);
    const bId = b.state?.members.find((m) => m.name === '비비')?.id as string;
    assert(!!bId, '재접속용 participantId 확보');

    b.sock.disconnect(); // 네트워크 끊김 흉내
    await wait(120);
    assert(
      host.state?.members.find((m) => m.id === bId)?.connected === false,
      '끊긴 참가자는 connected=false 로 표시 (방에는 유지)'
    );

    // 같은 participantId 로 재접속
    const b2 = await connect();
    await new Promise<void>((res, rej) => {
      b2.sock.emit('rejoin', { code, participantId: bId }, (r) => (r.ok ? res() : rej(new Error(r.error))));
    });
    await wait(80);
    assert(b2.state?.code === code, '재접속 후 동일 방 상태 수신');
    assert(
      host.state?.members.find((m) => m.id === bId)?.connected === true,
      '재접속 후 connected=true 로 복구'
    );
    host.sock.disconnect();
    b2.sock.disconnect();
  }

  // ===== 시나리오 6: 기권 처리 (건의/투표) =====
  console.log('\n[시나리오 6] 기권 처리 — 건의/투표');
  {
    const host = await connect();
    const code = await createRoom(host, '방장', 4);
    const b = await connect();
    const cc = await connect();
    await joinRoom(b, code, '비비');
    await joinRoom(cc, code, '씨씨');
    await wait(50);
    host.sock.emit('startGame');
    await waitPhase(host, 'suggest');

    // host·b 건의, cc 기권 → 기권자는 후보에 기여 안 함, 전원 제출로 조기 종료
    await pick(host, '초밥');
    await pick(b, '국밥');
    await abstain(cc);
    await waitPhase(host, 'vote');
    assert((host.state?.candidates.length ?? 0) === 2, '기권자는 후보에 기여하지 않음 (후보 2개)');

    // 투표: host·b 초밥, cc 기권 → 초밥 2표
    await pick(host, '초밥');
    await pick(b, '초밥');
    await abstain(cc);
    await waitPhase(host, 'result');
    assert(
      host.state?.result?.winner === '초밥' && host.state?.result?.votes === 2,
      '기권 1명 제외, 초밥 2표로 선정'
    );
    host.sock.disconnect();
    b.sock.disconnect();
    cc.sock.disconnect();
  }

  await wait(100);
  console.log(`\n결과: ${passes} passed, ${failures} failed`);
  httpServer.close();
  process.exit(failures > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error('테스트 실행 오류:', e);
  process.exit(1);
});
