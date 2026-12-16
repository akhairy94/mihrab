export function normalizeHeading(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

export function turnDelta(target: number, heading: number): number {
  return normalizeHeading(target - heading + 180) - 180;
}

type HeadingReading = { trueHeading: number; magHeading: number; accuracy: number };
export type CompassReading = { heading: number; reference: "true" | "magnetic" };

export function calibratedHeading(reading: HeadingReading): CompassReading | null {
  if (!Number.isFinite(reading.accuracy) || reading.accuracy < 2) return null;
  // Expo uses -1 when no declination-corrected heading is available.
  if (Number.isFinite(reading.trueHeading) && reading.trueHeading !== -1) {
    return { heading: normalizeHeading(reading.trueHeading), reference: "true" };
  }
  if (Number.isFinite(reading.magHeading) && reading.magHeading >= 0) {
    return { heading: normalizeHeading(reading.magHeading), reference: "magnetic" };
  }
  return null;
}

export function smoothHeading(previous: CompassReading | null, next: CompassReading): CompassReading {
  if (!previous || previous.reference !== next.reference) return next;
  const delta = turnDelta(next.heading, previous.heading);
  return { ...next, heading: normalizeHeading(previous.heading + delta * 0.55) };
}
