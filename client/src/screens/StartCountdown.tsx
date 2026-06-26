import { useEffect, useState } from 'react';
import type { RoomState } from '../protocol.ts';
import { serverTimeNow } from '../socket.ts';

// "시작" 직후 모든 참가자에게 보이는 3초 카운트다운 (서버 시각 기준 동기화).
function remainingSec(endsAt: number | null): number {
  if (endsAt === null) return 0;
  return Math.max(0, Math.ceil((endsAt - serverTimeNow()) / 1000));
}

export function StartCountdown({ state }: { state: RoomState }) {
  const endsAt = state.phaseEndsAt;
  const [remaining, setRemaining] = useState<number>(() => remainingSec(endsAt));

  useEffect(() => {
    const tick = () => setRemaining(remainingSec(endsAt));
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [endsAt]);

  const started = remaining <= 0;

  return (
    <div className="screen">
      <div className="card countdown-card">
        <p className="countdown-msg">{started ? '시작!' : `${remaining}초 뒤 시작됩니다`}</p>
        <div className="countdown-number" key={remaining}>
          {started ? '🍽️' : remaining}
        </div>
        <p className="countdown-sub">
          {started ? '건의함으로 이동 중…' : '먹고 싶은 메뉴를 떠올려 보세요!'}
        </p>
      </div>
    </div>
  );
}
