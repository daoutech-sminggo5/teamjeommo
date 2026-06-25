import { useState } from 'react';
import type { RoomState } from '../protocol.ts';
import { CharacterAvatar } from '../components/CharacterAvatar.tsx';

interface WaitingRoomProps {
  state: RoomState;
  myParticipantId: string | null;
  onStart: () => void;
  onLeave: () => void;
}

export function WaitingRoom({ state, myParticipantId, onStart, onLeave }: WaitingRoomProps) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(state.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // 클립보드 미지원/거부 시 대체 동작
      const ok = window.prompt('참가 코드 (복사하세요)', state.code);
      void ok;
    }
  }

  return (
    <div className="screen waiting-room">
      <div className="card room-card">
        <button className="leave-btn" onClick={onLeave} title="메인으로">
          ← 나가기
        </button>
        <h2 className="room-heading">대기실</h2>

        <div className="code-box">
          <span className="code-label">참가 코드</span>
          <div className="code-row">
            <span className="code-value">{state.code}</span>
            <button className="btn btn-ghost btn-sm" onClick={copyCode}>
              {copied ? '복사됨!' : '복사'}
            </button>
          </div>
        </div>

        <p className="member-count">
          {state.members.length} / {state.maxMembers} 명
        </p>

        <div className="member-grid">
          {state.members.map((m) => (
            <div key={m.id} className="member-cell">
              <CharacterAvatar n={m.character} name={m.name} dimmed={!m.connected} size={76} />
              {myParticipantId !== null && m.id === myParticipantId && (
                <span className="me-badge">나</span>
              )}
            </div>
          ))}
        </div>

        {state.isHost ? (
          <button className="btn btn-primary btn-lg full-width" onClick={onStart}>
            시작하기
          </button>
        ) : (
          <p className="waiting-hint">방장이 시작하기를 기다리는 중…</p>
        )}
      </div>
    </div>
  );
}
