import AsyncStorage from "@react-native-async-storage/async-storage";
import { dayKey } from "./format";

const key = "mihrab-dhikr-progress-v1";

export type SessionProgress = {
  counts: Record<string, number>;
  done: Record<string, boolean>;
};

type Store = {
  day: string;
  sessions: Record<string, SessionProgress>;
};

const emptySession = (): SessionProgress => ({ counts: {}, done: {} });

async function readStore(): Promise<Store> {
  const today = dayKey(new Date());
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return { day: today, sessions: {} };
  try {
    const parsed = JSON.parse(raw) as Store;
    if (parsed.day !== today) return { day: today, sessions: {} };
    return { day: today, sessions: parsed.sessions ?? {} };
  } catch {
    return { day: today, sessions: {} };
  }
}

async function writeStore(store: Store) {
  await AsyncStorage.setItem(key, JSON.stringify(store));
}

export async function loadSessionProgress(sessionKey: string): Promise<SessionProgress> {
  const store = await readStore();
  return store.sessions[sessionKey] ?? emptySession();
}

export async function saveSessionProgress(sessionKey: string, progress: SessionProgress): Promise<void> {
  const store = await readStore();
  store.sessions[sessionKey] = progress;
  await writeStore(store);
}

const tasbihKey = "mihrab-tasbih-v1";

export type TasbihTarget = 33 | 99 | 100 | 0;

export type TasbihState = {
  day: string;
  count: number;
  totalToday: number;
  target: TasbihTarget;
  phraseIndex: number;
};

export function defaultTasbihState(): TasbihState {
  return {
    day: dayKey(new Date()),
    count: 0,
    totalToday: 0,
    target: 33,
    phraseIndex: 0,
  };
}

export async function loadTasbihState(): Promise<TasbihState> {
  const today = dayKey(new Date());
  const raw = await AsyncStorage.getItem(tasbihKey);
  if (!raw) return defaultTasbihState();
  try {
    const parsed = JSON.parse(raw) as Partial<TasbihState>;
    const target: TasbihTarget =
      parsed.target === 33 || parsed.target === 99 || parsed.target === 100 || parsed.target === 0
        ? parsed.target
        : 33;
    const phraseIndex = typeof parsed.phraseIndex === "number" && parsed.phraseIndex >= 0 ? parsed.phraseIndex : 0;
    if (parsed.day !== today) {
      return { day: today, count: 0, totalToday: 0, target, phraseIndex };
    }
    return {
      day: today,
      count: typeof parsed.count === "number" ? parsed.count : 0,
      totalToday: typeof parsed.totalToday === "number" ? parsed.totalToday : 0,
      target,
      phraseIndex,
    };
  } catch {
    return defaultTasbihState();
  }
}

export async function saveTasbihState(state: TasbihState): Promise<void> {
  await AsyncStorage.setItem(tasbihKey, JSON.stringify({ ...state, day: dayKey(new Date()) }));
}
