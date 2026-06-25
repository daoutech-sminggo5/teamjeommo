import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import type { RoomState } from '../protocol.ts';

interface ResultScreenProps {
  state: RoomState;
  onReturn: () => void;
}

function fireConfetti() {
  const base = { startVelocity: 45, spread: 360, ticks: 80, zIndex: 9999 };
  confetti({ ...base, particleCount: 120, origin: { x: 0.3, y: 0.5 } });
  confetti({ ...base, particleCount: 120, origin: { x: 0.7, y: 0.5 } });
  window.setTimeout(() => {
    confetti({ ...base, particleCount: 80, origin: { x: 0.5, y: 0.4 } });
  }, 350);
}

export function ResultScreen({ state, onReturn }: ResultScreenProps) {
  const result = state.result;

  useEffect(() => {
    if (result) fireConfetti();
  }, [result]);

  if (!result) {
    return (
      <div className="screen result-screen">
        <div className="card result-card">
          <p className="status-main">결과를 불러오는 중…</p>
        </div>
      </div>
    );
  }

  const maxCount = result.tally.reduce((m, t) => Math.max(m, t.count), 0);

  return (
    <div className="screen result-screen">
      <div className="card result-card">
        <p className="result-eyebrow">🎉 오늘의 팀점은</p>
        <h1 className="result-winner">{result.winner}</h1>
        <p className="result-votes">총 {result.votes}표로 선정!</p>

        {result.tally.length > 0 && (
          <ol className="tally-list">
            {result.tally.map((t, i) => {
              const ratio = maxCount > 0 ? t.count / maxCount : 0;
              return (
                <li key={t.name} className={`tally-row${i === 0 ? ' tally-top' : ''}`}>
                  <span className="tally-rank">{i + 1}</span>
                  <span className="tally-name">{t.name}</span>
                  <span className="tally-bar-wrap">
                    <span className="tally-bar" style={{ width: `${ratio * 100}%` }} />
                  </span>
                  <span className="tally-count">{t.count}표</span>
                </li>
              );
            })}
          </ol>
        )}

        <button className="btn btn-primary btn-lg full-width" onClick={onReturn}>
          메인화면 가기
        </button>
      </div>
    </div>
  );
}
