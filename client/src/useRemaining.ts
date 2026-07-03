import { useEffect, useState } from 'react';
import { serverTimeNow } from './socket.ts';

// endsAt(서버 시각 기준)까지 남은 초. 100ms 간격으로 갱신.
function compute(endsAt: number | null): number {
  if (endsAt === null) return 0;
  return Math.max(0, Math.ceil((endsAt - serverTimeNow()) / 1000));
}

export function useRemaining(endsAt: number | null): number {
  const [remaining, setRemaining] = useState<number>(() => compute(endsAt));
  useEffect(() => {
    const tick = () => setRemaining(compute(endsAt));
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [endsAt]);
  return remaining;
}

/** 남은 시간이 5초 미만(4초 이하)이고 아직 진행 중이면 true — 긴박함 표시용 */
export function isUrgent(endsAt: number | null, remaining: number): boolean {
  return endsAt !== null && remaining > 0 && remaining < 5;
}
