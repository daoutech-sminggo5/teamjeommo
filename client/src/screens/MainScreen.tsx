import { useState } from 'react';
import { CharacterAvatar } from '../components/CharacterAvatar.tsx';

interface MainScreenProps {
  onCreate: (name: string, maxMembers: number) => Promise<string | null>;
  onJoin: (code: string, name: string) => Promise<string | null>;
}

type ModalKind = 'none' | 'create' | 'join';

export function MainScreen({ onCreate, onJoin }: MainScreenProps) {
  const [modal, setModal] = useState<ModalKind>('none');

  // create form
  const [createName, setCreateName] = useState('');
  const [maxMembers, setMaxMembers] = useState(7);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createBusy, setCreateBusy] = useState(false);

  // join form
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinBusy, setJoinBusy] = useState(false);

  function closeModal() {
    setModal('none');
    setCreateError(null);
    setJoinError(null);
  }

  async function handleCreate() {
    const name = createName.trim();
    if (!name) {
      setCreateError('이름을 입력해 주세요.');
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const err = await onCreate(name, maxMembers);
    setCreateBusy(false);
    if (err) {
      setCreateError(err);
    }
    // 성공 시 roomState 가 도착하며 화면이 전환됨
  }

  async function handleJoin() {
    const code = joinCode.trim().toUpperCase();
    const name = joinName.trim();
    if (!code) {
      setJoinError('참가 코드를 입력해 주세요.');
      return;
    }
    if (!name) {
      setJoinError('이름을 입력해 주세요.');
      return;
    }
    setJoinBusy(true);
    setJoinError(null);
    const err = await onJoin(code, name);
    setJoinBusy(false);
    if (err) {
      setJoinError(err);
    }
  }

  return (
    <div className="screen main-screen">
      <div className="card main-card">
        <div className="hero">
          <CharacterAvatar n={2} size={104} />
          <CharacterAvatar n={4} size={104} />
        </div>
        <h1 className="title">팀점 뭐먹죠?</h1>
        <p className="subtitle">우리 팀 점심, 다 같이 정해요!</p>
        <div className="main-actions">
          <button className="btn btn-primary btn-lg" onClick={() => setModal('create')}>
            방 만들기
          </button>
          <button className="btn btn-secondary btn-lg" onClick={() => setModal('join')}>
            참가하기
          </button>
        </div>
      </div>

      {modal === 'create' && (
        <div className="modal-overlay">
          <div className="modal">
            <h2 className="modal-title">방 만들기</h2>
            <label className="field">
              <span className="field-label">이름</span>
              <input
                className="input"
                type="text"
                maxLength={10}
                value={createName}
                placeholder="이름 (최대 10자)"
                autoFocus
                onChange={(e) => setCreateName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              />
            </label>
            <label className="field">
              <span className="field-label">최대 인원</span>
              <select
                className="input"
                value={maxMembers}
                onChange={(e) => setMaxMembers(Number(e.target.value))}
              >
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}명
                  </option>
                ))}
              </select>
            </label>
            {createError && <p className="error-text">{createError}</p>}
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={closeModal} disabled={createBusy}>
                취소
              </button>
              <button className="btn btn-primary" onClick={handleCreate} disabled={createBusy}>
                {createBusy ? '만드는 중…' : '만들기'}
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === 'join' && (
        <div className="modal-overlay">
          <div className="modal">
            <h2 className="modal-title">참가하기</h2>
            <label className="field">
              <span className="field-label">이름</span>
              <input
                className="input"
                type="text"
                maxLength={10}
                value={joinName}
                placeholder="이름 (최대 10자)"
                autoFocus
                onChange={(e) => setJoinName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
              />
            </label>
            <label className="field">
              <span className="field-label">참가 코드</span>
              <input
                className="input input-code"
                type="text"
                maxLength={6}
                value={joinCode}
                placeholder="예: ABCD12"
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
              />
            </label>
            {joinError && <p className="error-text">{joinError}</p>}
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={closeModal} disabled={joinBusy}>
                취소
              </button>
              <button className="btn btn-primary" onClick={handleJoin} disabled={joinBusy}>
                {joinBusy ? '입장 중…' : '입장'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
