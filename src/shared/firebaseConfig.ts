const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};
const apiKey = env.VITE_FIREBASE_API_KEY;
const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN;
const projectId = env.VITE_FIREBASE_PROJECT_ID;
const appId = env.VITE_FIREBASE_APP_ID;
export const firebaseConfig = apiKey && authDomain && projectId && appId ? { apiKey, authDomain, projectId, appId } : null;
const first = env.VITE_CHESS_PLAYER_ONE?.trim().toLowerCase();
const second = env.VITE_CHESS_PLAYER_TWO?.trim().toLowerCase();
export const chessPlayers = first && second && first !== second ? [first, second] as const : null;
