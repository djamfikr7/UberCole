/**
 * maps/types.ts — Structural map types shared by the web stub, the native
 * WebView bridge and the in-app map controls.
 *
 * They mirror the `react-native-maps` surface we actually use, without
 * importing the package, so `@ubercole/ui` stays platform-agnostic.
 */

export interface MapCoordinate {
  latitude: number;
  longitude: number;
}

export interface MapRegion extends MapCoordinate {
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface MapEdgePadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Imperative camera API exposed by a MapView ref (react-native-maps shape). */
export interface MapCameraHandle {
  animateToRegion?: (region: MapRegion, durationMs?: number) => void;
  animateCamera?: (
    camera: { center?: MapCoordinate; zoom?: number },
    options?: { duration?: number },
  ) => void;
  fitToCoordinates?: (
    coordinates: MapCoordinate[],
    options?: { edgePadding?: MapEdgePadding; animated?: boolean },
  ) => void;
  getCamera?: () => unknown;
}

export type MapRef = { current: MapCameraHandle | null };
