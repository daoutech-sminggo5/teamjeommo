import { useEffect, useRef, useState } from 'react';
import type { RoomState } from './protocol.ts';
import {
  socket,
  saveSession,
  loadSession,
  clearSession,
  setServerOffset,
} from './socket.ts';
import { MainScreen } from './screens/MainScreen.tsx';
import { WaitingRoom } from './screens/WaitingRoom.tsx';
import { StartCountdown } from './screens/StartCountdown.tsx';
import { SuggestBox } from './screens/SuggestBox.tsx';
import { VoteBox } from './screens/VoteBox.tsx';
import { ResultScreen } from './screens/ResultScreen.tsx';
import { Toast } from './components/Toast.tsx';
import { SurpriseEffect } from './components/SurpriseEffect.tsx';
import { useRemaining, isUrgent } from './useRemaining.ts';

type View = 'main' | 'room';

export function App() {
  const [view, setView] = useState<View>('main');
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [rejoining, setRejoining] = useState(false);
  const [surprise, setSurprise] = useState(false);
  const [myParticipantId, setMyParticipantId] = useState<string | null>(
    () => loadSession()?.participantId ?? null
  );

  const toastTimer = useRef<number | null>(null);
  const surpriseTimer = useRef<number | null>(null);

  // 타이머가 도는 단계(건의/투표)에서만 남은 시간을 추적해 촉박함(<5초)을 감지
  const timerEndsAt =
    roomState && (roomState.phase === 'suggest' || roomState.phase === 'vote')
      ? roomState.phaseEndsAt
      : null;
  const remaining = useRemaining(timerEndsAt);
  const urgent = isUrgent(timerEndsAt, remaining);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }

  function triggerSurprise() {
    setSurprise(true);
    if (surpriseTimer.current !== null) window.clearTimeout(surpriseTimer.current);
    surpriseTimer.current = window.setTimeout(() => setSurprise(false), 1600);
  }

  useEffect(() => {
    function onRoomState(s: RoomState) {
      setServerOffset(s.serverNow);
      setRoomState(s);
      setView('room');
      setRejoining(false);
    }
    function onNotice(p: { message: string }) {
      showToast(p.message);
      if (p.message.includes('동점')) triggerSurprise();
    }
    function onKicked(p: { reason: string }) {
      clearSession();
      setMyParticipantId(null);
      setRoomState(null);
      setView('main');
      setRejoining(false);
      window.alert(p.reason);
    }

    socket.on('roomState', onRoomState);
    socket.on('notice', onNotice);
    socket.on('kicked', onKicked);

    // 새로고침/재접속 복구
    const session = loadSession();
    if (session) {
      setRejoining(true);
      socket.emit('rejoin', { code: session.code, participantId: session.participantId }, (r) => {
        if (!r.ok) {
          clearSession();
          setMyParticipantId(null);
          setRejoining(false);
        }
        // 성공 시 roomState 가 도착하며 화면 전환
      });
    }

    return () => {
      socket.off('roomState', onRoomState);
      socket.off('notice', onNotice);
      socket.off('kicked', onKicked);
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
      if (surpriseTimer.current !== null) window.clearTimeout(surpriseTimer.current);
    };
  }, []);

  function handleCreate(name: string, maxMembers: number): Promise<string | null> {
    return new Promise((resolve) => {
      socket.emit('createRoom', { name, maxMembers }, (r) => {
        if (r.ok && r.roomCode && r.participantId) {
          saveSession({ code: r.roomCode, participantId: r.participantId });
          setMyParticipantId(r.participantId);
          resolve(null);
        } else {
          resolve(r.error ?? '방을 만들지 못했습니다.');
        }
      });
    });
  }

  function handleJoin(code: string, name: string): Promise<string | null> {
    return new Promise((resolve) => {
      socket.emit('joinRoom', { code, name }, (r) => {
        if (r.ok && r.participantId) {
          saveSession({ code: code.toUpperCase(), participantId: r.participantId });
          setMyParticipantId(r.participantId);
          resolve(null);
        } else {
          resolve(r.error ?? '유효하지 않은 참가 코드 입니다.');
        }
      });
    });
  }

  function handleStart() {
    socket.emit('startGame');
  }

  function handleSelect(item: string) {
    socket.emit('selectItem', { item });
  }

  function handleSubmit() {
    socket.emit('submit');
  }

  function handleAbstain() {
    socket.emit('abstain');
  }

  function handleReturnToMain() {
    socket.emit('returnToMain');
    clearSession();
    setMyParticipantId(null);
    setRoomState(null);
    setView('main');
  }

  function renderRoom(state: RoomState) {
    switch (state.phase) {
      case 'waiting':
        return (
          <WaitingRoom
            state={state}
            myParticipantId={myParticipantId}
            onStart={handleStart}
            onLeave={handleReturnToMain}
          />
        );
      case 'starting':
        return <StartCountdown state={state} />;
      case 'suggest':
        return (
          <SuggestBox
            state={state}
            onSelect={handleSelect}
            onSubmit={handleSubmit}
            onAbstain={handleAbstain}
          />
        );
      case 'vote':
        return (
          <VoteBox
            state={state}
            onSelect={handleSelect}
            onSubmit={handleSubmit}
            onAbstain={handleAbstain}
          />
        );
      case 'result':
        return <ResultScreen state={state} onReturn={handleReturnToMain} />;
      default:
        return null;
    }
  }

  return (
    <div className={`app${surprise ? ' app--shake' : ''}${urgent ? ' app--urgent' : ''}`}>
      {view === 'room' && roomState ? (
        renderRoom(roomState)
      ) : rejoining ? (
        <div className="screen">
          <div className="card reconnect-card">
            <p className="status-main">재접속 중…</p>
          </div>
        </div>
      ) : (
        <MainScreen onCreate={handleCreate} onJoin={handleJoin} />
      )}
      <Toast message={toast} />
      <SurpriseEffect active={surprise} />
    </div>
  );
}
