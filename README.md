# 팀점 뭐먹죠? 🍱

팀원끼리 점심 메뉴를 **건의 → 투표**로 실시간 결정하는 웹앱. 방을 만들어 참가 코드를 공유하면, 모두가 동시에 메뉴를 건의하고 투표해서 1등 음식점을 정합니다.

PRD: [`PRD_TEMPLATE.md`](./PRD_TEMPLATE.md)

## 기능 (PRD F-1 ~ F-7)

- **메인** — 방 만들기 / 참가하기
- **방 생성** — 랜덤 참가 코드(6자리), 최대 인원(1~10), 이름(10자 이내). 생성자는 방장(다른 사람에겐 표시되지 않음)
- **대기방** — 참가자에게 5종 캐릭터 무작위 배정, 방장만 시작 가능
- **건의함** — 60초 동안 미리 정의된 음식점 중 1개 건의. 중복은 자동 통합, 후보가 2개 미만이면 대기방 복귀
- **투표함** — 후보를 가나다순으로 보여주고 1개 투표(자기 건의도 가능). 60초 내 미투표 시 기권
- **결과** — 1등 음식점 + 득표수 + 폭죽 🎉. 동점이면 "동점이 발생했습니다" 알림 후 동점 후보로 재투표
- **실시간** — 대기 인원·60초 타이머(서버 시각 기준 동기화)·투표 현황이 모든 사용자에게 실시간 반영
- **복원력** — 끊겨도 재접속하면 상태 유지(서버 가동 중), 방장 이탈 시 남은 참가자에게 랜덤 위임

## 기술 스택

| 영역 | 기술 |
|------|------|
| 프론트엔드 | React 18 + Vite + TypeScript |
| 백엔드 | Node.js + Express + Socket.IO |
| 상태 저장 | **서버 인메모리** (DB 미사용) |
| 배포 | 단일 상시 가동 서버 (Render / Railway / 로컬) |

> 방 상태는 인메모리로만 관리합니다. 서버를 재시작하면 진행 중이던 방은 사라집니다(소규모·일회성 용도로 허용).

## 프로젝트 구조

```
teamjeommo/
├─ server/                # 백엔드 (Express + Socket.IO)
│  └─ src/
│     ├─ index.ts         # 서버 부트스트랩 (+ 프로덕션 정적 서빙)
│     ├─ gameServer.ts    # 게임 로직: 단계 전환·타이머·집계·재접속·방장 위임
│     ├─ room.ts          # 인메모리 방/참가자 모델 + 스냅샷
│     ├─ restaurants.ts   # 음식점 목록 (F-7, 코드 상수)
│     └─ protocol.ts      # Socket.IO 통신 계약 (client 와 동일하게 유지)
│  └─ test/flow.test.ts   # 전체 플로우 통합 테스트
├─ client/                # 프론트엔드 (React + Vite)
│  └─ src/
│     ├─ App.tsx, main.tsx, socket.ts, protocol.ts
│     ├─ screens/         # 메인·대기방·건의함·투표함·결과
│     └─ components/      # Timer·CharacterAvatar·Toast
│  └─ public/characters/  # 캐릭터 이미지 5종 (1~5.png)
└─ image/                 # 원본/누끼 캐릭터 에셋
```

## 실행 방법

### 1) 개발 모드 (핫리로드, 터미널 2개)

```bash
# 터미널 A — 백엔드 (포트 3001)
cd server
npm install
npm run dev

# 터미널 B — 프론트엔드 (포트 5173, /socket.io 는 3001로 프록시)
cd client
npm install
npm run dev
```

브라우저에서 **http://localhost:5173** 접속. 여러 탭/창을 열어 여러 참가자를 흉내낼 수 있습니다.

### 2) 프로덕션 모드 (단일 서버가 빌드된 클라이언트까지 서빙)

```bash
cd client && npm install && npm run build   # client/dist 생성
cd ../server && npm install && npm start     # 빌드 결과를 함께 서빙
```

기본 포트 **3001** (환경변수 `PORT` 로 변경 가능). 접속: http://localhost:3001

### 3) 테스트 / 타입체크

```bash
cd server && npx tsx test/flow.test.ts   # 게임 플로우 통합 테스트 (17 케이스)
cd server && npm run typecheck           # 백엔드 타입체크
cd client && npm run typecheck           # 프론트엔드 타입체크
```

## 배포 (예: Render)

- 단일 웹 서비스로 배포 (Socket.IO 상시 연결 때문에 서버리스/Vercel 부적합)
- Build Command: `cd client && npm install && npm run build && cd ../server && npm install`
- Start Command: `cd server && npm start`
- 서버가 `client/dist` 를 정적 서빙하므로 별도 프론트 호스팅 불필요

## 음식점 목록 변경 (F-7)

`server/src/restaurants.ts` 의 `RESTAURANTS` 배열을 수정한 뒤 재배포하면 됩니다.
