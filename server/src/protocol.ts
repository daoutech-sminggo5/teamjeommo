// protocol.ts — Socket.IO 통신 계약 (client/src/protocol.ts 와 100% 동일하게 유지할 것)

export type Phase = 'waiting' | 'starting' | 'suggest' | 'vote' | 'result';

/** 다른 참가자에게도 공개되는 멤버 정보 (방장 여부는 노출하지 않음) */
export interface PublicMember {
  id: string;
  name: string;
  character: number; // 1..5
  connected: boolean;
  submitted: boolean; // 현재 단계(suggest/vote)에서 제출 완료 여부
}

export interface TallyEntry {
  name: string;
  count: number;
}

export interface ResultData {
  winner: string;
  votes: number;
  tie: boolean; // 동점 재투표가 진행될 경우 true
  tally: TallyEntry[];
}

/** 수신자 개인화된 방 상태 스냅샷 (서버가 참가자별로 1건씩 emit) */
export interface RoomState {
  code: string;
  phase: Phase;
  maxMembers: number;
  members: PublicMember[];
  isHost: boolean; // 수신자가 방장인지
  phaseEndsAt: number | null; // epoch ms (서버 시계) — 타이머 종료 시각
  serverNow: number; // epoch ms (서버 시계) — 클라이언트 오프셋 계산용
  restaurants: string[]; // 미리 정의된 음식점 목록 (건의 단계)
  candidates: string[]; // 중복 제거·가나다순 정렬된 후보 (투표 단계)
  mySelection: string | null; // 수신자의 현재(임시) 선택
  iSubmitted: boolean; // 수신자가 이번 단계 제출 완료했는지
  result: ResultData | null;
}

// ---- client -> server ----
export interface ClientToServer {
  createRoom: (
    p: { name: string; maxMembers: number },
    ack: (r: { ok: boolean; roomCode?: string; participantId?: string; error?: string }) => void
  ) => void;
  joinRoom: (
    p: { code: string; name: string },
    ack: (r: { ok: boolean; participantId?: string; error?: string }) => void
  ) => void;
  rejoin: (
    p: { code: string; participantId: string },
    ack: (r: { ok: boolean; error?: string }) => void
  ) => void;
  startGame: () => void;
  selectItem: (p: { item: string }) => void; // 임시 선택 (건의/투표 공통)
  submit: () => void; // 최종선택 / 투표 확정
  abstain: () => void; // 기권 (선택 없이 제출 완료 처리)
  returnToMain: () => void;
}

// ---- server -> client ----
export interface ServerToClient {
  roomState: (s: RoomState) => void;
  notice: (p: { message: string }) => void; // 일시 알림 (후보 부족, 동점 등)
  kicked: (p: { reason: string }) => void; // 방 종료/퇴장
}

export const START_COUNTDOWN_SECONDS = 3;
export const SUGGEST_SECONDS = 60;
export const VOTE_SECONDS = 30;
export const CHARACTER_COUNT = 5;
