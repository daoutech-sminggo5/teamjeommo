// 인메모리 방/참가자 모델 + 스냅샷 빌더 (순수 데이터 계층, io 의존 없음)
import type { Phase, PublicMember, ResultData, RoomState } from './protocol';
import { CHARACTER_COUNT } from './protocol';
import { RESTAURANTS } from './restaurants';

export interface Participant {
  id: string;
  name: string;
  character: number; // 1..CHARACTER_COUNT
  isHost: boolean;
  socketId: string | null;
  connected: boolean;
  selection: string | null; // 이번 단계의 임시 선택
  submitted: boolean; // 이번 단계 제출 완료 여부
  removeTimer?: ReturnType<typeof setTimeout>; // 재접속 유예 후 제거 타이머
}

export interface Room {
  code: string;
  maxMembers: number;
  phase: Phase;
  participants: Map<string, Participant>; // key: participant id
  order: string[]; // 표시 안정성을 위한 입장 순서
  candidates: string[]; // 투표 단계 후보 (중복 제거·정렬됨)
  result: ResultData | null;
  phaseEndsAt: number | null; // epoch ms
  phaseTimer?: ReturnType<typeof setTimeout>;
  deleteTimer?: ReturnType<typeof setTimeout>; // 전원 이탈 시 방 삭제 타이머
}

// 혼동하기 쉬운 문자(O,0,I,1,L) 제외
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function genCode(existing: Set<string>): string {
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
  } while (existing.has(code));
  return code;
}

export function randomCharacter(): number {
  return 1 + Math.floor(Math.random() * CHARACTER_COUNT);
}

export function publicMembers(room: Room): PublicMember[] {
  return room.order
    .map((id) => room.participants.get(id))
    .filter((p): p is Participant => !!p)
    .map((p) => ({
      id: p.id,
      name: p.name,
      character: p.character,
      connected: p.connected,
      submitted: p.submitted,
    }));
}

/** 특정 참가자 시점의 개인화된 방 상태 스냅샷 */
export function buildState(room: Room, me: Participant): RoomState {
  return {
    code: room.code,
    phase: room.phase,
    maxMembers: room.maxMembers,
    members: publicMembers(room),
    isHost: me.isHost,
    phaseEndsAt: room.phaseEndsAt,
    serverNow: Date.now(),
    restaurants: room.phase === 'suggest' ? RESTAURANTS : [],
    candidates: room.phase === 'vote' ? room.candidates : [],
    mySelection: me.selection,
    iSubmitted: me.submitted,
    result: room.result,
  };
}
