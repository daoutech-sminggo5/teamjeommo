import { io, Socket } from 'socket.io-client';
import type { ServerToClient, ClientToServer } from './protocol.ts';

// 같은 오리진으로 연결 (dev: Vite 프록시, prod: Express 서빙)
export const socket: Socket<ServerToClient, ClientToServer> = io({ autoConnect: true });

// ---- 세션 영속화 ----
const SESSION_KEY = 'teamjeommo_session';

export interface Session {
  code: string;
  participantId: string;
}

export function saveSession(session: Session): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // 저장 실패는 무시 (프라이빗 모드 등)
  }
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (typeof parsed.code === 'string' && typeof parsed.participantId === 'string') {
      return { code: parsed.code, participantId: parsed.participantId };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // 무시
  }
}

// ---- 서버 시간 오프셋 ----
let serverOffset = 0;

export function setServerOffset(serverNow: number): void {
  serverOffset = serverNow - Date.now();
}

export function serverTimeNow(): number {
  return Date.now() + serverOffset;
}
