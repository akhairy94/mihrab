import { createNavigationContainerRef } from "@react-navigation/native";
import type { RootStackParamList } from "./navigation";

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

export function openMushaf(page: number) {
  if (navigationRef.isReady()) navigationRef.navigate("Reader", { page });
}
