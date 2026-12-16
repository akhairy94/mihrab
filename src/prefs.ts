import AsyncStorage from "@react-native-async-storage/async-storage";

const onboardingKey = "mihrab-onboarding-done-v1";
const seenVersionKey = "mihrab-seen-version-v1";

export async function loadOnboardingDone(): Promise<boolean> {
  return (await AsyncStorage.getItem(onboardingKey)) === "1";
}

export async function saveOnboardingDone(): Promise<void> {
  await AsyncStorage.setItem(onboardingKey, "1");
}

export async function loadSeenVersion(): Promise<string | null> {
  return AsyncStorage.getItem(seenVersionKey);
}

export async function saveSeenVersion(version: string): Promise<void> {
  await AsyncStorage.setItem(seenVersionKey, version);
}
