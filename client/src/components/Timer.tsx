import { useEffect, useState } from 'react';
import { serverTimeNow } from '../socket.ts';

interface TimerProps {
  endsAt: number | null;
  /** 진행바 기준 총 시간(초). 기본 60 */
  totalSeconds?: number;
}

function computeRemaining(endsAt: number): number {
  return Math.max(0, Math.ceil((endsAt - serverTimeNow()) / 1000));
}

export function Timer({ endsAt, totalSeconds = 60 }: TimerProps) {
  const [remaining, setRemaining] = useState<number>(() =>
    endsAt === null ? 0 : computeRemaining(endsAt)
  );

  useEffect(() => {
    if (endsAt === null) return;
    setRemaining(computeRemaining(endsAt));
    const id = window.setInterval(() => {
      setRemaining(computeRemaining(endsAt));
    }, 250);
    return () => window.clearInterval(id);
  }, [endsAt]);

  if (endsAt === null) return null;

  const ratio = Math.max(0, Math.min(1, remaining / totalSeconds));
  const urgent = remaining <= 10;

  return (
    <div className="timer">
      <div className={`timer-count${urgent ? ' timer-urgent' : ''}`}>{remaining}초</div>
      <div className="timer-bar">
        <div
          className={`timer-bar-fill${urgent ? ' timer-bar-urgent' : ''}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}
