import type { LabConfig, LabVenue } from "./types";
export interface LabFace { v: [number, number, number]; rgb: number; light: number; group: string; texture: { id: number; uv: number[] } | null }
export class Geometry {
  vertices: [number, number, number][];
  faces: LabFace[];
  /** Seat samples: [vertex index, color, shade]. */
  seats: [number, number, number][];
  textures: ImageData[];
}
export function buildModel(v: LabVenue, c: LabConfig): Geometry;
