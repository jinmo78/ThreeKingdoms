// 브라우저 저장소 접근. 쿠키 차단·사생활 보호 모드에서는 localStorage가 예외를 던지므로,
// 그때는 이 접속 동안만 메모리에 두고 게임은 계속되게 한다.
const memory = new Map<string, string>();

export const safeStorage = {
  getItem(key: string): string | null {
    const kept = memory.get(key);
    if (kept !== undefined) return kept;
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
      memory.delete(key);
    } catch {
      memory.set(key, value);
    }
  },
  removeItem(key: string) {
    memory.delete(key);
    try {
      localStorage.removeItem(key);
    } catch { /* 접근 자체가 막힌 경우 */ }
  },
};

/** 세이브 전용. 내용이 깨져 있으면 원문을 옆에 남기고 빈 기록으로 시작한다. */
export const saveStorage = {
  ...safeStorage,
  getItem(key: string): string | null {
    const raw = safeStorage.getItem(key);
    if (raw === null) return null;
    try {
      JSON.parse(raw);
      return raw;
    } catch {
      safeStorage.setItem(`${key}-broken`, raw);
      return null;
    }
  },
};
