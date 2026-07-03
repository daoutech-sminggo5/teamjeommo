import type { RoomState } from '../protocol.ts';
import { SUGGEST_SECONDS } from '../protocol.ts';
import { Timer } from '../components/Timer.tsx';

interface SuggestBoxProps {
  state: RoomState;
  onSelect: (item: string) => void;
  onSubmit: () => void;
  onAbstain: () => void;
}

export function SuggestBox({ state, onSelect, onSubmit, onAbstain }: SuggestBoxProps) {
  const abstained = state.iSubmitted && state.mySelection === null;
  const submittedCount = state.members.filter((m) => m.submitted).length;
  const total = state.members.length;

  return (
    <div className="screen phase-screen">
      <div className="card phase-card">
        <header className="phase-header">
          <h2 className="phase-title">🍽️ 건의함</h2>
          <Timer endsAt={state.phaseEndsAt} totalSeconds={SUGGEST_SECONDS} />
        </header>

        <div className="phase-body">
          <aside className="phase-status">
            {state.iSubmitted ? (
              <div className="status-locked">
                <div className="status-emoji">{abstained ? '🙅' : '✅'}</div>
                <p className="status-main">{abstained ? '기권했어요' : '건의 완료!'}</p>
                <p className="status-sub">다른 사람을 기다리는 중…</p>
              </div>
            ) : (
              <div className="status-active">
                <p className="status-main">먹고 싶은 곳을 골라주세요</p>
                <p className="status-sub">
                  {state.mySelection
                    ? `선택: ${state.mySelection}`
                    : '메뉴를 선택한 뒤 최종선택하세요.'}
                </p>
              </div>
            )}
            <p className="progress-text">
              제출 {submittedCount} / 총 {total}
            </p>
          </aside>

          <div className="menu-list" role="listbox" aria-label="음식점 목록">
            {state.restaurants.map((item) => {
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
            {state.iSubmitted ? '제출 완료' : '최종선택'}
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
