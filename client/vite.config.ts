import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 개발 시 Socket.IO 연결(/socket.io)을 백엔드(3001)로 프록시한다.
// 프로덕션에서는 백엔드 Express 가 빌드된 정적 파일을 직접 서빙하므로 프록시 불필요.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});
