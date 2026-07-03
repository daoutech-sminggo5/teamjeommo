import type { RoomState } from '../protocol.ts';
import { VOTE_SECONDS } from '../protocol.ts';
import { Timer } from '../components/Timer.tsx';

interface VoteBoxProps {
  state: RoomState;
  onSelect: (item: string) => void;
  onSubmit: () => void;
  onAbstain: () => void;
}

export function VoteBox({ state, onSelect, onSubmit, onAbstain }: VoteBoxProps) {
  const abstained = state.iSubmitted && state.mySelection === null;
  const votedCount = state.members.filter((m) => m.submitted).length;
  const total = state.members.length;

  return (
    <div className="screen phase-screen">
      <div className="card phase-card">
        <header className="phase-header">
          <h2 className="phase-title">🗳️ 투표함</h2>
          <Timer endsAt={state.phaseEndsAt} totalSeconds={VOTE_SECONDS} />
        </header>

        <div className="phase-body">
          <aside className="phase-status">
            {state.iSubmitted ? (
              <div className="status-locked">
                <div className="status-emoji">{abstained ? '🙅' : '✅'}</div>
                <p className="status-main">{abstained ? '기권했어요' : '투표 완료!'}</p>
                <p className="status-sub">결과 집계를 기다리는 중…</p>
              </div>
            ) : (
              <div className="status-active">
                <p className="status-main">가장 가고 싶은 곳에 투표!</p>
                <p className="status-sub">
                  {state.mySelection ? `선택: ${state.mySelection}` : '후보를 선택하세요.'}
                </p>
              </div>
            )}
            <p className="progress-text">
              투표 {votedCount} / 총 {total}
            </p>
            <p className="abstain-hint">※ 시간 내 미선택 시 기권 처리돼요.</p>
          </aside>

          <div className="menu-list" role="listbox" aria-label="후보 목록">
            {state.candidates.map((item) => {
              const selected = state.mySelection === item;
              return (
                <button
                  key={item}
                  className={`menu-item${selected ? ' menu-item-selected' : ''}`}
                  role="option"
                  aria-selected={selected}
                  disabled={state.iSubmitted}
                  onClick={() => onSelect(item)}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <footer className="phase-footer">
          <button
            className="btn btn-primary btn-lg full-width"
            disabled={state.iSubmitted || !state.mySelection}
            onClick={onSubmit}
          >
            {state.iSubmitted ? '투표 완료' : '투표하기'}
          </button>
          <button
            className="btn btn-ghost full-width abstain-btn"
            disabled={state.iSubmitted}
            onClick={onAbstain}
          >
            기권
          </button>
        </footer>
      </div>
    </div>
  );
}
