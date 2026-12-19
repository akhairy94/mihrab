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

const KAABA_LAT = 21.4225;
const KAABA_LON = 39.8262;
const EARTH_RADIUS_KM = 6371;

/** Great-circle distance in kilometers from the given coordinates to the Kaaba. */
export function distanceToKaabaKm(latitude: number, longitude: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(KAABA_LAT - latitude);
  const dLon = toRad(KAABA_LON - longitude);
  const lat1 = toRad(latitude);
  const lat2 = toRad(KAABA_LAT);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}
