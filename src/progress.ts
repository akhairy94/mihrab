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
