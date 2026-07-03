// 게임 진행 로직: 방 생성/참가/재접속, 단계 전환, 타이머, 집계, 동점 재투표,
// 재접속 유지, 방장 위임 등 모든 실시간 처리를 담당한다.
import type { Server, Socket } from 'socket.io';
import type { ClientToServer, ServerToClient, TallyEntry } from './protocol';
import { START_COUNTDOWN_SECONDS, SUGGEST_SECONDS, VOTE_SECONDS } from './protocol';
import {
  type Participant,
  type Room,
  buildState,
  genCode,
  randomCharacter,
} from './room';
import { RESTAURANTS } from './restaurants';

type IOServer = Server<ClientToServer, ServerToClient>;
type IOSocket = Socket<ClientToServer, ServerToClient>;

const DISCONNECT_GRACE_MS = 90_000; // 끊긴 참가자를 제거하기 전 재접속 유예
const EMPTY_ROOM_TTL_MS = 120_000; // 전원 끊긴 방을 삭제하기 전 유예

let pidSeq = 0;
function newParticipantId(): string {
  pidSeq += 1;
  return `p_${Date.now().toString(36)}_${pidSeq}_${Math.floor(Math.random() * 1e6).toString(36)}`;
}

function sortKo(arr: string[]): string[] {
  return [...arr].sort((a, b) => a.localeCompare(b, 'ko'));
}

export class GameServer {
  private rooms = new Map<string, Room>();
  private socketIndex = new Map<string, { code: string; id: string }>(); // socketId -> 위치

  constructor(private io: IOServer) {}

  register(socket: IOSocket): void {
    socket.on('createRoom', (p, ack) => this.onCreate(socket, p, ack));
    socket.on('joinRoom', (p, ack) => this.onJoin(socket, p, ack));
    socket.on('rejoin', (p, ack) => this.onRejoin(socket, p, ack));
    socket.on('startGame', () => this.onStart(socket));
    socket.on('selectItem', (p) => this.onSelect(socket, p));
    socket.on('submit', () => this.onSubmit(socket));
    socket.on('abstain', () => this.onAbstain(socket));
    socket.on('returnToMain', () => this.onReturnToMain(socket));
    socket.on('disconnect', () => this.onDisconnect(socket));
  }

  // ---------- helpers ----------
  private bind(socket: IOSocket, code: string, id: string): void {
    this.socketIndex.set(socket.id, { code, id });
  }

  private ctx(socket: IOSocket): { room: Room; me: Participant } | null {
    const idx = this.socketIndex.get(socket.id);
    if (!idx) return null;
    const room = this.rooms.get(idx.code);
    if (!room) return null;
    const me = room.participants.get(idx.id);
    if (!me) return null;
    return { room, me };
  }

  private broadcast(room: Room): void {
    for (const p of room.participants.values()) {
      if (p.connected && p.socketId) {
        this.io.to(p.socketId).emit('roomState', buildState(room, p));
      }
    }
  }

  private clearPhaseTimer(room: Room): void {
    if (room.phaseTimer) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = undefined;
    }
    room.phaseEndsAt = null;
  }

  private setPhaseTimer(room: Room, seconds: number, cb: () => void): void {
    this.clearPhaseTimer(room);
    room.phaseEndsAt = Date.now() + seconds * 1000;
    room.phaseTimer = setTimeout(cb, seconds * 1000);
  }

  private connectedParticipants(room: Room): Participant[] {
    return [...room.participants.values()].filter((p) => p.connected);
  }

  // ---------- room lifecycle ----------
  private onCreate(
    socket: IOSocket,
    p: { name: string; maxMembers: number },
    ack: (r: { ok: boolean; roomCode?: string; participantId?: string; error?: string }) => void
  ): void {
    const name = (p.name ?? '').trim().slice(0, 10);
    if (!name) return ack({ ok: false, error: '이름을 입력해주세요.' });
    const max = Math.min(10, Math.max(1, Math.floor(p.maxMembers || 1)));

    const code = genCode(new Set(this.rooms.keys()));
    const id = newParticipantId();
    const room: Room = {
      code,
      maxMembers: max,
      phase: 'waiting',
      participants: new Map(),
      order: [],
      candidates: [],
      result: null,
      phaseEndsAt: null,
    };
    const me: Participant = {
      id,
      name,
      character: randomCharacter(),
      isHost: true,
      socketId: socket.id,
      connected: true,
      selection: null,
      submitted: false,
    };
    room.participants.set(id, me);
    room.order.push(id);
    this.rooms.set(code, room);

    this.bind(socket, code, id);
    socket.join(code);
    ack({ ok: true, roomCode: code, participantId: id });
    this.broadcast(room);
  }

  private onJoin(
    socket: IOSocket,
    p: { code: string; name: string },
    ack: (r: { ok: boolean; participantId?: string; error?: string }) => void
  ): void {
    const code = (p.code ?? '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return ack({ ok: false, error: '유효하지 않은 참가 코드 입니다.' });
    if (room.phase !== 'waiting') return ack({ ok: false, error: '이미 시작된 방입니다.' });
    if (room.participants.size >= room.maxMembers) {
      return ack({ ok: false, error: '정원이 가득 찼습니다.' });
    }
    const name = (p.name ?? '').trim().slice(0, 10);
    if (!name) return ack({ ok: false, error: '이름을 입력해주세요.' });

    const id = newParticipantId();
    const me: Participant = {
      id,
      name,
      character: randomCharacter(),
      isHost: false,
      socketId: socket.id,
      connected: true,
      selection: null,
      submitted: false,
    };
    room.participants.set(id, me);
    room.order.push(id);
    if (room.deleteTimer) {
      clearTimeout(room.deleteTimer);
      room.deleteTimer = undefined;
    }

    this.bind(socket, code, id);
    socket.join(code);
    ack({ ok: true, participantId: id });
    this.broadcast(room);
  }

  private onRejoin(
    socket: IOSocket,
    p: { code: string; participantId: string },
    ack: (r: { ok: boolean; error?: string }) => void
  ): void {
    const code = (p.code ?? '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return ack({ ok: false, error: '방을 찾을 수 없습니다.' });
    const me = room.participants.get(p.participantId);
    if (!me) return ack({ ok: false, error: '참가 정보를 찾을 수 없습니다.' });

    if (me.removeTimer) {
      clearTimeout(me.removeTimer);
      me.removeTimer = undefined;
    }
    if (room.deleteTimer) {
      clearTimeout(room.deleteTimer);
      room.deleteTimer = undefined;
    }
    me.socketId = socket.id;
    me.connected = true;

    this.bind(socket, code, me.id);
    socket.join(code);
    ack({ ok: true });
    this.broadcast(room);
  }

  private onStart(socket: IOSocket): void {
    const ctx = this.ctx(socket);
    if (!ctx) return;
    const { room, me } = ctx;
    if (!me.isHost) return;
    if (room.phase !== 'waiting') return;
    this.startCountdown(room);
  }

  // ---------- phase transitions ----------
  private resetSelections(room: Room): void {
    for (const p of room.participants.values()) {
      p.selection = null;
      p.submitted = false;
    }
  }

  // 시작 버튼 → 3초 카운트다운 후 건의함 시작 (모든 참가자 동기화)
  private startCountdown(room: Room): void {
    room.phase = 'starting';
    room.candidates = [];
    room.result = null;
    this.resetSelections(room);
    this.setPhaseTimer(room, START_COUNTDOWN_SECONDS, () => this.startSuggest(room));
    this.broadcast(room);
  }

  private startSuggest(room: Room): void {
    room.phase = 'suggest';
    room.candidates = [];
    room.result = null;
    this.resetSelections(room);
    this.setPhaseTimer(room, SUGGEST_SECONDS, () => this.endSuggest(room));
    this.broadcast(room);
  }

  private endSuggest(room: Room): void {
    this.clearPhaseTimer(room);
    const picks = [...room.participants.values()]
      .filter((p) => p.submitted && p.selection)
      .map((p) => p.selection as string);
    const unique = Array.from(new Set(picks));

    if (unique.length < 2) {
      this.io
        .to(room.code)
        .emit('notice', { message: '건의된 후보가 2개 미만이라 대기방으로 돌아갑니다.' });
      this.toWaiting(room);
      return;
    }
    room.candidates = sortKo(unique);
    this.startVote(room);
  }

  private startVote(room: Room): void {
    room.phase = 'vote';
    room.result = null;
    this.resetSelections(room);
    this.setPhaseTimer(room, VOTE_SECONDS, () => this.endVote(room));
    this.broadcast(room);
  }

  private endVote(room: Room): void {
    this.clearPhaseTimer(room);
    const votes = [...room.participants.values()]
      .filter((p) => p.submitted && p.selection && room.candidates.includes(p.selection))
      .map((p) => p.selection as string);

    const counts = new Map<string, number>();
    for (const c of room.candidates) counts.set(c, 0);
    for (const v of votes) counts.set(v, (counts.get(v) ?? 0) + 1);

    const tally: TallyEntry[] = [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));

    const maxCount = tally.length ? tally[0].count : 0;
    if (maxCount === 0) {
      this.io.to(room.code).emit('notice', { message: '투표한 사람이 없어 다시 투표합니다.' });
      this.startVote(room); // 동일 후보로 재투표
      return;
    }

    const winners = tally.filter((t) => t.count === maxCount).map((t) => t.name);
    if (winners.length > 1) {
      this.io
        .to(room.code)
        .emit('notice', { message: '동점이 발생했습니다. 동점 후보로 재투표를 진행합니다.' });
      room.candidates = sortKo(winners);
      this.startVote(room);
      return;
    }

    room.phase = 'result';
    room.phaseEndsAt = null;
    room.result = { winner: winners[0], votes: maxCount, tie: false, tally };
    this.broadcast(room);
  }

  private toWaiting(room: Room): void {
    this.clearPhaseTimer(room);
    room.phase = 'waiting';
    room.candidates = [];
    room.result = null;
    this.resetSelections(room);
    this.broadcast(room);
  }

  /** 연결된 참가자 전원이 제출했으면 단계를 조기 종료한다. */
  private maybeAdvance(room: Room): void {
    if (room.phase !== 'suggest' && room.phase !== 'vote') return;
    const connected = this.connectedParticipants(room);
    if (connected.length === 0) return;
    if (!connected.every((p) => p.submitted)) return;
    if (room.phase === 'suggest') this.endSuggest(room);
    else this.endVote(room);
  }

  // ---------- player actions ----------
  private onSelect(socket: IOSocket, p: { item: string }): void {
    const ctx = this.ctx(socket);
    if (!ctx) return;
    const { room, me } = ctx;
    if (room.phase !== 'suggest' && room.phase !== 'vote') return;
    if (me.submitted) return; // 제출 후 변경 불가
    const allowed = room.phase === 'suggest' ? RESTAURANTS : room.candidates;
    if (!allowed.includes(p.item)) return;
    me.selection = p.item;
    this.broadcast(room);
  }

  private onSubmit(socket: IOSocket): void {
    const ctx = this.ctx(socket);
    if (!ctx) return;
    const { room, me } = ctx;
    if (room.phase !== 'suggest' && room.phase !== 'vote') return;
    if (!me.selection) return;
    me.submitted = true;
    this.broadcast(room);
    this.maybeAdvance(room);
  }

  // 기권: 선택 없이 제출 완료 처리 (건의/투표 공통). 집계에서는 제외됨.
  private onAbstain(socket: IOSocket): void {
    const ctx = this.ctx(socket);
    if (!ctx) return;
    const { room, me } = ctx;
    if (room.phase !== 'suggest' && room.phase !== 'vote') return;
    if (me.submitted) return;
    me.selection = null;
    me.submitted = true;
    this.broadcast(room);
    this.maybeAdvance(room);
  }

  private onReturnToMain(socket: IOSocket): void {
    const ctx = this.ctx(socket);
    if (!ctx) return;
    const { room, me } = ctx;
    socket.leave(room.code);
    this.socketIndex.delete(socket.id);
    this.removeParticipant(room, me.id, true);
  }

  // ---------- disconnect / removal ----------
  private onDisconnect(socket: IOSocket): void {
    const idx = this.socketIndex.get(socket.id);
    if (!idx) return;
    this.socketIndex.delete(socket.id);
    const room = this.rooms.get(idx.code);
    if (!room) return;
    const me = room.participants.get(idx.id);
    if (!me) return;

    me.connected = false;
    me.socketId = null;

    // 방장이 끊기면 즉시 다른 연결된 참가자에게 위임
    if (me.isHost) this.migrateHost(room, me.id);

    // 유예 후 제거 (재접속하면 취소됨)
    me.removeTimer = setTimeout(() => this.removeParticipant(room, me.id, true), DISCONNECT_GRACE_MS);

    this.scheduleEmptyDeletion(room);
    this.broadcast(room);
    this.maybeAdvance(room); // 남은 연결자들이 모두 제출했을 수 있음
  }

  private migrateHost(room: Room, leavingId: string): void {
    const candidates = this.connectedParticipants(room).filter((p) => p.id !== leavingId);
    if (candidates.length === 0) return; // 위임할 대상 없음 (방이 곧 비워짐)
    for (const p of room.participants.values()) p.isHost = false;
    const next = candidates[Math.floor(Math.random() * candidates.length)];
    next.isHost = true;
  }

  private ensureHost(room: Room): void {
    if ([...room.participants.values()].some((p) => p.isHost)) return;
    const connected = this.connectedParticipants(room);
    const pool = connected.length > 0 ? connected : [...room.participants.values()];
    if (pool.length === 0) return;
    pool[Math.floor(Math.random() * pool.length)].isHost = true;
  }

  private removeParticipant(room: Room, id: string, broadcastAfter: boolean): void {
    const p = room.participants.get(id);
    if (!p) return;
    if (p.removeTimer) {
      clearTimeout(p.removeTimer);
      p.removeTimer = undefined;
    }
    const wasHost = p.isHost;
    room.participants.delete(id);
    room.order = room.order.filter((x) => x !== id);

    if (room.participants.size === 0) {
      this.deleteRoom(room);
      return;
    }
    if (wasHost) this.ensureHost(room);
    if (broadcastAfter) this.broadcast(room);
    this.maybeAdvance(room);
  }

  private scheduleEmptyDeletion(room: Room): void {
    if (this.connectedParticipants(room).length > 0) {
      if (room.deleteTimer) {
        clearTimeout(room.deleteTimer);
        room.deleteTimer = undefined;
      }
      return;
    }
    if (!room.deleteTimer) {
      room.deleteTimer = setTimeout(() => this.deleteRoom(room), EMPTY_ROOM_TTL_MS);
    }
  }

  private deleteRoom(room: Room): void {
    this.clearPhaseTimer(room);
    if (room.deleteTimer) {
      clearTimeout(room.deleteTimer);
      room.deleteTimer = undefined;
    }
    for (const p of room.participants.values()) {
      if (p.removeTimer) clearTimeout(p.removeTimer);
    }
    this.rooms.delete(room.code);
  }
}
