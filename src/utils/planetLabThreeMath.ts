/**
 * Pure 3D coordinate, orbital, and atmospheric-scaling math helpers for the
 * Three.js Planet Lab simulators. Kept dependency-free from WebGL/DOM so
 * every transform can be unit-tested cleanly.
 */

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

const DEG_TO_RAD = Math.PI / 180;

/**
 * Converts geographic (latitude, longitude) in degrees to 3D Cartesian coordinates
 * aligned exactly with Three.js `SphereGeometry` equirectangular UV mapping
 * (where u=0 is -180°W, u=0.5 is 0° Prime Meridian at +X, and +90°E is -Z).
 */
export function latLonToCartesian(
  latDeg: number,
  lonDeg: number,
  radius: number
): Vec3Tuple {
  const clampedLat = Math.max(-90, Math.min(90, latDeg));
  const phi = (lonDeg + 180) * DEG_TO_RAD;
  const theta = (90 - clampedLat) * DEG_TO_RAD;
  const sinTheta = Math.sin(theta);

  return {
    x: -radius * Math.cos(phi) * sinTheta,
    y: radius * Math.cos(theta),
    z: radius * Math.sin(phi) * sinTheta,
  };
}

/**
 * Computes Euler Y and X rotation angles (radians) so a globe rotates the target
 * (latDeg, lonDeg) directly toward the +Z front-facing camera axis.
 */
export function targetGlobeRotationForLatLon(
  latDeg: number,
  lonDeg: number
): { rotY: number; rotX: number } {
  // At lon=0°, surface point sits on +X (angle 0 from +X). To bring +X to +Z, rotate Y by -PI/2.
  // Increasing lon shifts toward -Z, so add lon*DEG_TO_RAD to bring East longitudes around to +Z.
  const rotY = -Math.PI / 2 - lonDeg * DEG_TO_RAD;
  const rotX = Math.max(-1.25, Math.min(1.25, latDeg * DEG_TO_RAD * 0.85));
  return { rotY, rotX };
}

/**
 * Samples an elevated spherical Great-Circle flight arc between two geographic
 * coordinates using normalized slerp with an antipodal fallback guard.
 */
export function buildGreatCircleArcPoints(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
  radius: number,
  maxAltitude: number,
  segments: number = 64
): Vec3Tuple[] {
  const safeSegments = Math.max(4, Math.round(segments));
  const p0 = latLonToCartesian(fromLat, fromLon, 1);
  const p1 = latLonToCartesian(toLat, toLon, 1);

  const dot = Math.max(-1, Math.min(1, p0.x * p1.x + p0.y * p1.y + p0.z * p1.z));
  const omega = Math.acos(dot);

  // Scale arc peak naturally by angular distance so short hops stay sleek and long flights soar cleanly.
  const angularFraction = Math.min(1, omega / Math.PI);
  const peakAltitude = maxAltitude * (0.28 + 0.72 * Math.sin(angularFraction * Math.PI * 0.5));

  const points: Vec3Tuple[] = [];
  for (let i = 0; i <= safeSegments; i++) {
    const t = i / safeSegments;
    let ux: number;
    let uy: number;
    let uz: number;

    if (omega < 1e-4) {
      ux = p0.x;
      uy = p0.y;
      uz = p0.z;
    } else if (Math.PI - omega < 1e-3) {
      // Near-antipodal fallback: bend smoothly over the North Pole direction
      const midX = -p0.z;
      const midY = 0.85;
      const midZ = p0.x;
      const midLen = Math.hypot(midX, midY, midZ) || 1;
      const a = 1 - t;
      const bx = a * a * p0.x + 2 * a * t * (midX / midLen) + t * t * p1.x;
      const by = a * a * p0.y + 2 * a * t * (midY / midLen) + t * t * p1.y;
      const bz = a * a * p0.z + 2 * a * t * (midZ / midLen) + t * t * p1.z;
      const len = Math.hypot(bx, by, bz) || 1;
      ux = bx / len;
      uy = by / len;
      uz = bz / len;
    } else {
      const sinOmega = Math.sin(omega);
      const w0 = Math.sin((1 - t) * omega) / sinOmega;
      const w1 = Math.sin(t * omega) / sinOmega;
      ux = w0 * p0.x + w1 * p1.x;
      uy = w0 * p0.y + w1 * p1.y;
      uz = w0 * p0.z + w1 * p1.z;
    }

    const elevation = Math.sin(t * Math.PI) * peakAltitude;
    const r = radius + elevation;
    points.push({ x: ux * r, y: uy * r, z: uz * r });
  }

  return points;
}

/**
 * Computes heliocentric 3D orbital position for Earth around the Sun at a given
 * month index (0 = Jan .. 11 = Dec, supports continuous fractional months).
 *
 * Coordinate convention:
 * Earth's North axial tilt leans toward +X (constant inertial direction toward Polaris).
 * - Month 5 (June Solstice): Earth sits at -X so the North Pole leans TOWARD the Sun (+X).
 * - Month 11 (December Solstice): Earth sits at +X so the North Pole leans AWAY from the Sun.
 * - Month 2 (March Equinox) & Month 8 (September Equinox): Earth sits on ±Z.
 */
export function computeOrbitEarthPosition(
  monthIndex: number,
  orbitRadiusX: number = 3.55,
  orbitRadiusZ: number = 3.2
): Vec3Tuple {
  // Map month 11 (Dec) -> angle 0 (+X), month 2 (Mar) -> -PI/2 (-Z), month 5 (Jun) -> -PI (-X)
  const angle = -((monthIndex - 11) / 12) * Math.PI * 2;
  return {
    x: Math.cos(angle) * orbitRadiusX,
    y: 0,
    z: Math.sin(angle) * orbitRadiusZ,
  };
}

/**
 * Computes directional sunlight vector for the Day & Climate planet-view shader
 * given solar hour (0..24) and solar declination (-23.44..+23.44 deg).
 */
export function computeSunDirectionForHour(
  hour24: number,
  solarDeclinationDeg: number
): Vec3Tuple {
  // At 06:00 (sunrise), Sun rises in the East (+X); at 12:00 (noon), Sun shines from +Z
  // (viewer-facing meridian); at 18:00 (sunset), Sun sets in the West (-X).
  const hourAngle = ((hour24 - 12) / 24) * Math.PI * 2;
  const declRad = solarDeclinationDeg * DEG_TO_RAD;
  const cosDecl = Math.cos(declRad);

  return {
    x: -Math.sin(hourAngle) * cosDecl,
    y: Math.sin(declRad),
    z: Math.cos(hourAngle) * cosDecl,
  };
}

/**
 * Piecewise perceptual height curve mapping real altitude (0..600 km) into
 * normalized vertical position (0..1) inside the 3D Atmospheric Column so every
 * atmospheric band (Troposphere 0-12, Stratosphere 12-50, Mesosphere 50-85,
 * Thermosphere 85-500, Exosphere 500-600) has balanced visual room.
 */
export function altitudeKmToNormalizedHeight(altitudeKm: number): number {
  const km = Math.max(0, Math.min(600, altitudeKm));
  if (km <= 12) {
    return (km / 12) * 0.22;
  }
  if (km <= 50) {
    return 0.22 + ((km - 12) / 38) * 0.22;
  }
  if (km <= 85) {
    return 0.44 + ((km - 50) / 35) * 0.18;
  }
  if (km <= 500) {
    return 0.62 + ((km - 85) / 415) * 0.26;
  }
  return 0.88 + ((km - 500) / 100) * 0.12;
}

/**
 * Computes smooth exploded cutaway offset vector along the front-right cutaway
 * axis (+1, +0.35, +1) for each concentric layer in the Inside Earth simulator.
 */
export function computeExplodedLayerOffset(
  layerId: 'crust' | 'mantle' | 'outer-core' | 'inner-core',
  explodeFactor: number
): Vec3Tuple {
  const f = Math.max(0, Math.min(1, explodeFactor));
  const scaleByLayer: Record<'crust' | 'mantle' | 'outer-core' | 'inner-core', number> = {
    crust: -0.52,
    mantle: -0.14,
    'outer-core': 0.26,
    'inner-core': 0.68,
  };
  const s = scaleByLayer[layerId] * f;
  return {
    x: s * 0.72,
    y: s * 0.22,
    z: s * 0.72,
  };
}
