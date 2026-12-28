// 로그인된 계정의 세이브를 Firestore saves/{uid} 한 문서에 둔다.
// 이 브라우저 localStorage가 플레이 중의 원본이고, 클라우드에는 잠시 모았다가 올린다.
import { FirebaseError } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getRedirectResult,
  linkWithPopup,
  linkWithRedirect,
  onAuthStateChanged,
  setPersistence,
  signInAnonymously,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { doc, getDoc, runTransaction } from 'firebase/firestore/lite';
import { cloudConfigured, firebaseAuth, firebaseDb } from './firebase';
import { decideSync, progressSignature, type RemoteSave, type SyncBase } from './reconcile';
import { useCloud, type CloudUser } from './account';
import { applySaveState, isFromOtherTab, useGame } from '../store/gameStore';
import { SAVE_VERSION, migrateSave, pickSave, sanitizeSave, saveSignature, type SaveData } from '../store/saveData';
import { safeStorage } from '../store/storage';

const BASE_KEY = 'oath-banner-sync-base';
const ENTER_KEY = 'oath-banner-enter-after-auth';
/** 구글 리다이렉트가 끝난 직후. 삼성 브라우저는 sessionStorage를 비우는 경우가 있다. */
let redirectEnter = false;

let booted = false;
let hydrated = false;
let applying = false;
let canUpload = false;
let pending = false;
let timer = 0;
let authGen = 0;
/** 진행 중인 업로드. 겹쳐 올리면 내가 방금 올린 기록을 다른 기기의 기록으로 오해한다. */
let uploading: Promise<void> | null = null;
let checking = false;
let checkedAt = 0;
const RECHECK_MS = 60_000;

// 탭끼리 같은 기준을 보도록 메모리가 아니라 저장소에서 매번 읽는다
function readBase(uid: string): SyncBase | null {
  try {
    const base = JSON.parse(safeStorage.getItem(BASE_KEY) ?? 'null') as Partial<SyncBase> | null;
    if (!base || base.uid !== uid || typeof base.updatedAt !== 'number' || typeof base.signature !== 'string') return null;
    return { uid, updatedAt: base.updatedAt, signature: base.signature };
  } catch {
    return null;
  }
}

function writeBase(uid: string, updatedAt: number, save: SaveData) {
  safeStorage.setItem(BASE_KEY, JSON.stringify({ uid, updatedAt, signature: progressSignature(save) } satisfies SyncBase));
}

function currentSave(): SaveData {
  return sanitizeSave(pickSave(useGame.getState()));
}

function cloudUser(user: User): CloudUser {
  return {
    uid: user.uid,
    anonymous: user.isAnonymous,
    email: user.email,
    name: user.displayName,
  };
}

function noticeFor(code: string): string {
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/popup-blocked') return '팝업 차단 · 허용 필요';
  if (code === 'auth/unauthorized-domain') return '허용되지 않은 도메인';
  if (code === 'auth/network-request-failed' || code === 'unavailable') return '클라우드에 닿지 못했습니다. 이 브라우저의 기록은 남아 있습니다.';
  return '클라우드 저장에 실패했습니다. 이 브라우저의 기록은 남아 있습니다.';
}

function fail(error: unknown) {
  const notice = noticeFor(error instanceof FirebaseError ? error.code : '');
  if (!notice) {
    useCloud.setState({ busy: false });
    return;
  }
  const signedIn = useCloud.getState().user != null;
  useCloud.setState({ phase: signedIn ? 'error' : 'signed-out', notice, failed: true, busy: false });
}

function settled() {
  useCloud.setState({ phase: 'ready', notice: '', failed: false, conflict: null });
}

class StaleError extends Error {
  constructor(readonly remote: RemoteSave) {
    super('stale');
  }
}

function parseRemote(data: Record<string, unknown>): RemoteSave {
  const version = typeof data.version === 'number' ? data.version : 0;
  return { save: migrateSave(data.save, version), updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0 };
}

async function readRemote(uid: string): Promise<RemoteSave | null> {
  const snap = await getDoc(doc(firebaseDb(), 'saves', uid));
  return snap.exists() ? parseRemote(snap.data()) : null;
}

async function writeRemote(uid: string, save: SaveData, updatedAt: number, force: boolean) {
  const ref = doc(firebaseDb(), 'saves', uid);
  await runTransaction(firebaseDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!force && snap.exists()) {
      const remote = parseRemote(snap.data());
      // 기기마다 시계가 다르므로 크기가 아니라 '내가 마지막으로 본 그 기록인지'만 본다
      if (remote.updatedAt !== readBase(uid)?.updatedAt) throw new StaleError(remote);
    }
    tx.set(ref, { version: SAVE_VERSION, updatedAt, save });
  });
}

function applyRemote(uid: string, remote: RemoteSave) {
  applying = true;
  try {
    applySaveState(remote.save);
  } finally {
    applying = false;
  }
  writeBase(uid, remote.updatedAt, remote.save);
}

async function upload(force: boolean) {
  const user = useCloud.getState().user;
  if (!user || !canUpload) return;
  const gen = authGen;
  const save = currentSave();
  const updatedAt = Math.max(Date.now(), (readBase(user.uid)?.updatedAt ?? 0) + 1);
  useCloud.setState({ phase: 'syncing' });
  try {
    await writeRemote(user.uid, save, updatedAt, force);
    if (gen !== authGen) return;
    writeBase(user.uid, updatedAt, save);
    settled();
    if (saveSignature(currentSave()) !== saveSignature(save)) scheduleUpload();
  } catch (error) {
    if (gen !== authGen) return;
    if (error instanceof StaleError) {
      canUpload = false;
      useCloud.setState({
        phase: 'ready',
        notice: '',
        failed: false,
        conflict: { local: currentSave(), remote: error.remote.save, remoteAt: error.remote.updatedAt },
      });
      return;
    }
    fail(error);
  }
}

async function uploadNow(force: boolean) {
  while (uploading) await uploading;
  const run = upload(force).finally(() => { uploading = null; });
  uploading = run;
  await run;
}

function wantEnterAfterAuth() {
  try { localStorage.setItem(ENTER_KEY, '1'); } catch { /* 사생활 보호 모드 */ }
  try { sessionStorage.setItem(ENTER_KEY, '1'); } catch { /* ignore */ }
}

function hasEnterIntent() {
  if (redirectEnter) return true;
  try {
    if (localStorage.getItem(ENTER_KEY) === '1') return true;
  } catch { /* ignore */ }
  try {
    return sessionStorage.getItem(ENTER_KEY) === '1';
  } catch {
    return false;
  }
}

function clearEnterIntent() {
  redirectEnter = false;
  try { localStorage.removeItem(ENTER_KEY); } catch { /* ignore */ }
  try { sessionStorage.removeItem(ENTER_KEY); } catch { /* ignore */ }
}

/** 로그인 버튼으로 들어온 경우에만 게임을 연다. 첫 화면 로고로 돌아온 경우는 그대로 둔다. */
function enterGameAfterAuth() {
  if (!hasEnterIntent() || useCloud.getState().conflict) return;
  clearEnterIntent();
  const game = useGame.getState();
  if (game.started && !game.entered) game.enter();
}

function scheduleUpload() {
  if (!canUpload || applying) return;
  pending = true;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { void flush(); }, 800);
}

async function flush() {
  if (!pending) return;
  pending = false;
  window.clearTimeout(timer);
  await uploadNow(false);
}

async function reconcile(user: User, gen: number): Promise<boolean> {
  canUpload = false;
  if (gen !== authGen) return false;
  useCloud.setState({ phase: 'syncing', user: cloudUser(user), conflict: null });
  let remote: RemoteSave | null = null;
  try {
    remote = await readRemote(user.uid);
  } catch (error) {
    if (gen === authGen) fail(error);
    return false;
  }
  if (gen !== authGen) return false;
  checkedAt = Date.now();
  const local = currentSave();
  const decision = decideSync(local, remote, readBase(user.uid));
  if (decision === 'conflict' && remote) {
    useCloud.setState({
      phase: 'ready',
      notice: '',
      failed: false,
      conflict: { local, remote: remote.save, remoteAt: remote.updatedAt },
    });
    return true;
  }
  canUpload = true;
  if (decision === 'upload') {
    // 방금 읽은 기록 위에 올린다. 그사이 다른 기기가 바꿨으면 writeRemote가 막는다.
    if (remote) writeBase(user.uid, remote.updatedAt, remote.save);
    await uploadNow(false);
    return gen === authGen;
  }
  if (remote) {
    if (decision === 'download') applyRemote(user.uid, remote);
    else writeBase(user.uid, remote.updatedAt, remote.save);
  }
  settled();
  return true;
}

/** 처음 맞추기에 실패했거나 다른 기기에서 하다 돌아온 경우, 클라우드를 다시 확인한다. */
export async function recheckCloud() {
  const { user: shown, conflict } = useCloud.getState();
  if (!cloudConfigured || !shown || conflict || checking || uploading) return;
  const user = firebaseAuth().currentUser;
  if (!user || user.uid !== shown.uid) return;
  checking = true;
  try {
    await reconcile(user, authGen);
  } finally {
    checking = false;
  }
}

function onVisible() {
  // 전투를 보는 중에 기록을 바꾸면 화면이 끊긴다. 바꿀 것이 남아 있으면 업로드가 먼저다.
  if (useGame.getState().view === 'battle' || pending || Date.now() - checkedAt < RECHECK_MS) return;
  checkedAt = Date.now();
  void recheckCloud();
}

async function adoptExistingGoogle(error: unknown) {
  if (!(error instanceof FirebaseError)) throw error;
  if (error.code !== 'auth/credential-already-in-use' && error.code !== 'auth/email-already-in-use') throw error;
  const credential = GoogleAuthProvider.credentialFromError(error);
  if (!credential) throw error;
  await signInWithCredential(firebaseAuth(), credential);
}

function shouldUseRedirect(error: unknown) {
  if (!(error instanceof FirebaseError)) return false;
  return error.code === 'auth/popup-blocked' || error.code === 'auth/operation-not-supported-in-this-environment';
}

async function google(auth: Auth) {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const current = auth.currentUser;
  try {
    // 삼성 브라우저는 리다이렉트 왕복에서 로그인 직후 표시를 잃는다. 팝업을 먼저 쓴다.
    if (current?.isAnonymous) await linkWithPopup(current, provider);
    else await signInWithPopup(auth, provider);
  } catch (error) {
    if (!shouldUseRedirect(error)) {
      await adoptExistingGoogle(error);
      return;
    }
    if (current?.isAnonymous) await linkWithRedirect(current, provider);
    else await signInWithRedirect(auth, provider);
  }
}

export function startCloudSync() {
  if (booted) return;
  booted = true;
  useCloud.setState({ configured: cloudConfigured, phase: cloudConfigured ? 'booting' : 'off' });
  if (!cloudConfigured) return;

  useGame.subscribe((state, prev) => {
    if (!hydrated || applying || isFromOtherTab()) return;
    if (saveSignature(state) === saveSignature(prev)) return;
    if (!canUpload && useCloud.getState().phase === 'error') onVisible();
    else scheduleUpload();
  });

  const boot = () => {
    if (hydrated) return;
    hydrated = true;
    void (async () => {
      const auth = firebaseAuth();
      auth.languageCode = 'ko';
      await setPersistence(auth, browserLocalPersistence);
      try {
        const redirected = await getRedirectResult(auth);
        if (redirected?.user) redirectEnter = true;
      } catch (error) {
        try {
          await adoptExistingGoogle(error);
        } catch (inner) {
          fail(inner);
        }
      }
      let activeUid: string | null = null;
      onAuthStateChanged(auth, (user) => {
        if (!user) {
          authGen += 1;
          activeUid = null;
          canUpload = false;
          pending = false;
          // 로그아웃한 동안의 진행은 어느 쪽이 맞는지 알 수 없으므로, 다음 로그인 때 다시 묻는다
          safeStorage.removeItem(BASE_KEY);
          if (!redirectEnter) clearEnterIntent();
          useCloud.setState({ phase: 'signed-out', user: null, conflict: null, busy: false });
          return;
        }
        // 토큰 갱신마다 기록을 다시 덮어쓰지 않는다. 계정이 바뀔 때만 맞춘다.
        if (user.uid === activeUid) return;
        const gen = ++authGen;
        activeUid = user.uid;
        void reconcile(user, gen).then((ok) => {
          if (gen !== authGen) return;
          if (ok) enterGameAfterAuth();
          else clearEnterIntent();
          useCloud.setState({ busy: false });
        });
      });
    })().catch(fail);
  };

  useGame.persist.onFinishHydration(boot);
  if (useGame.persist.hasHydrated()) boot();

  window.addEventListener('pagehide', () => { void flush(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush();
    else onVisible();
  });
  window.addEventListener('online', () => { void recheckCloud(); });
}

export async function signInGoogle() {
  if (!cloudConfigured) return;
  wantEnterAfterAuth();
  useCloud.setState({ busy: true, notice: '', failed: false });
  const before = firebaseAuth().currentUser?.uid ?? null;
  try {
    await google(firebaseAuth());
    // 익명 계정에 구글을 연결하면 uid가 그대로라 인증 리스너가 다시 돌지 않는다.
    const linked = firebaseAuth().currentUser;
    if (linked && linked.uid === before) {
      useCloud.setState({ user: cloudUser(linked), busy: false });
      enterGameAfterAuth();
    }
  } catch (error) {
    clearEnterIntent();
    fail(error);
  }
}

export async function signInGuest() {
  if (!cloudConfigured || useCloud.getState().user) return;
  wantEnterAfterAuth();
  useCloud.setState({ busy: true, notice: '', failed: false });
  try {
    await signInAnonymously(firebaseAuth());
  } catch (error) {
    clearEnterIntent();
    fail(error);
  }
}

export async function signOutCloud() {
  useCloud.setState({ busy: true });
  // 방금 한 진행이 아직 안 올라갔으면 올리고 나간다. 연결이 없으면 오래 붙잡지 않는다.
  if (pending || uploading) {
    pending = false;
    window.clearTimeout(timer);
    await Promise.race([uploadNow(false), new Promise((done) => { window.setTimeout(done, 3000); })]);
  }
  canUpload = false;
  clearEnterIntent();
  try {
    await signOut(firebaseAuth());
  } catch (error) {
    canUpload = true;
    fail(error);
    return;
  }
  useCloud.setState({
    phase: 'signed-out',
    user: null,
    conflict: null,
    busy: false,
    failed: false,
    notice: '이 브라우저의 진행은 남아 있습니다. 다른 기기에서는 로그인해야 이어집니다.',
  });
}

export async function keepLocalSave() {
  if (!useCloud.getState().conflict) return;
  canUpload = true;
  useCloud.setState({ busy: true });
  await uploadNow(true);
  useCloud.setState({ busy: false });
  enterGameAfterAuth();
}

export function keepCloudSave() {
  const { conflict, user } = useCloud.getState();
  if (!conflict || !user) return;
  applyRemote(user.uid, { save: conflict.remote, updatedAt: conflict.remoteAt });
  canUpload = true;
  settled();
  enterGameAfterAuth();
}
