/**
 * Shared game state for async play. Uses an explicitly configured Firebase project and requires new access rules before hosting.
 * The Firebase SDK is loaded from the CDN on demand so the rest of the site does not carry it.
 */
const V = '10.14.1';
import { firebaseConfig } from '../../shared/firebaseConfig';
import { t } from '../../shared/kidsMode';

export interface GameDoc {
  board: string; turn: 'w' | 'b'; castle: string; ep: number; half: number;
  white: string; black: string;
  over: boolean; result: string; winner: string; lobby?: boolean;
  from: number; to: number; n: number; moves: string[];
  endedAt: number; wins: Record<string, number>; games: number;
  /** When the game started or the last move was made (ms). */
  at?: number;
  /** Last "I'm waiting for you" nudge. */
  ping?: { by: string; at: number; seq: number };
}
export type NotifyMode = 'start' | 'move' | 'delay';
export interface Prefs { mode: NotifyMode; delayMin: number }
export const DEFAULT_PREFS: Prefs = { mode: 'start', delayMin: 60 };
export const prefsId = (email: string) => 'chess-prefs-' + email.toLowerCase().replace(/[^a-z0-9]/g, '_');
export interface Cloud {
  onUser(cb: (email: string | null, name: string) => void): void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  watch(cb: (d: GameDoc | null) => void, err: (m: string) => void): () => void;
  save(d: GameDoc): Promise<void>;
  ping(by: string, seq: number): Promise<void>;
  /** Writes the small public events doc (first names, event type, timestamps only; no board, no emails). */
  announce(patch: Record<string, unknown>): Promise<void>;
  watchPrefs(email: string, cb: (p: Prefs) => void): () => void;
  savePrefs(email: string, p: Prefs): Promise<void>;
}

const dyn = (u: string): Promise<any> => import(/* @vite-ignore */ u);

export async function connect(): Promise<Cloud> {
  if (!firebaseConfig) throw new Error(t('Online chess is not configured.', 'שחמט אונליין עוד לא מוגדר כאן.'));
  const [app, auth, fs] = await Promise.all([
    dyn(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    dyn(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    dyn(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
  ]);
  // The default app shares the configured sign-in with progress sync.
  const fb = app.getApps().length ? app.getApp() : app.initializeApp(firebaseConfig);
  const a = auth.getAuth(fb);
  const db = fs.getFirestore(fb);
  const ref = fs.doc(db, 'items', 'chess-main');
  return {
    onUser: (cb) => auth.onAuthStateChanged(a, (u: any) => cb(u?.email ?? null, (u?.displayName || u?.email || '').split(' ')[0])),
    signIn: async () => {
      await auth.setPersistence(a, auth.browserLocalPersistence);
      await auth.signInWithPopup(a, new auth.GoogleAuthProvider());
    },
    signOut: () => auth.signOut(a),
    watch: (cb, err) => fs.onSnapshot(ref, (s: any) => cb(s.exists() ? (s.data() as GameDoc) : null),
      (e: any) => err(e.code === 'permission-denied' ? t("This Google account isn't on the access list.", 'חשבון ה־Google הזה לא ברשימת המורשים.') : String(e.message || e))),
    announce: (patch) => fs.setDoc(fs.doc(db, 'items', 'chess-events'), { type: 'chessevents', text: 'Chess events', ...patch }, { merge: true }),
    ping: (by, seq) => fs.updateDoc(ref, { ping: { by, at: Date.now(), seq } }),
    watchPrefs: (email, cb) => fs.onSnapshot(fs.doc(db, 'items', prefsId(email)), (s: any) => cb(s.exists() ? { ...DEFAULT_PREFS, ...s.data() } : DEFAULT_PREFS), () => {}),
    savePrefs: (email, p) => fs.setDoc(fs.doc(db, 'items', prefsId(email)), { ...p, type: 'chessprefs', text: 'Chess notification settings', by: email, ts: fs.serverTimestamp() }),
    save: (d) => fs.setDoc(ref, { ...d, type: 'chess', text: 'Chess game', by: a.currentUser?.email ?? '', ts: fs.serverTimestamp() }),
  };
}