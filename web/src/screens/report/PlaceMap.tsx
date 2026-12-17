import { lazy, Suspense, useMemo, useRef } from "react";
import { config } from "../../config";
import type { Pin } from "../../map/SodiumMap";
import { Bi, Button } from "../../ui";
import { where as copy } from "./copy";
import type { Point } from "./where";

// MapLibre is most of the bundle; loading it lazily lets the question and the
// form paint first on a slow phone.
const SodiumMap = lazy(() => import("../../map/SodiumMap").then((m) => ({ default: m.SodiumMap })));

export function PlaceMap({
  point,
  accuracy,
  onPick,
  compact,
}: {
  point: Point | null;
  accuracy: number | null;
  onPick: (p: Point) => void;
  compact: boolean;
}) {
  const centre = useRef<Point>(point ?? config.city.centre);
  const pins = useMemo<Pin[]>(() => (point ? [{ id: "spot", ...point, kind: "target" }] : []), [point]);
  const area = useMemo(
    () => (point && accuracy && accuracy > 30 ? { ...point, radius_m: accuracy } : undefined),
    [point, accuracy],
  );

  return (
    <div className="rp-map-wrap">
      {/* The size lives on a wrapper because MapLibre adds its own classes to the
          map container, which a changing className would wipe. */}
      <div className="rp-map" data-compact={compact || undefined}>
        <Suspense fallback={null}>
          <SodiumMap
            height="100%"
            center={point ?? config.city.centre}
            zoom={point ? 16 : 11}
            pins={pins}
            area={area}
            onMapClick={onPick}
            onMoveEnd={(c) => (centre.current = c)}
            label={copy.mapLabel}
          />
        </Suspense>
        <span className="rp-crosshair" aria-hidden="true" />
      </div>
      {/* Tapping is not possible from a keyboard or screen reader; panning the
          focused map with arrow keys and pinning its centre is. */}
      <Button onClick={() => onPick(centre.current)} className="rp-pin-centre">
        <Bi text={copy.pinCentre} />
      </Button>
    </div>
  );
}
