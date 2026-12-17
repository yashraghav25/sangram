import type { FeatureCollection } from "geojson";
import {
  type GeoJSONSource,
  Map as MlMap,
  type MapLayerMouseEvent,
  NavigationControl,
  setWorkerUrl,
  type StyleSpecification,
} from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map.css";
import { useEffect, useRef } from "react";
import { config } from "../config";

export type Glow = {
  id: string;
  lat: number;
  lon: number;
  /** 0..1; a hot report is 1 and fades toward 0 as it goes cold. */
  intensity: number;
  tone: "sodium" | "ember" | "quiet";
};

export type Pin = { id: string; lat: number; lon: number; kind: "shelter" | "you" | "target" };

// The bundler copies the worker as its own file; MapLibre otherwise looks for it
// beside its own script, where neither the dev server nor the build puts it.
setWorkerUrl(workerUrl);

const TONE = { sodium: "#F2A541", ember: "#E2553A", quiet: "#8FA3B0" };

// Without a key (local dev before the Location API key exists) the map still
// renders as fog so screens can be built and reviewed.
const FALLBACK: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "fog", type: "background", paint: { "background-color": "#1E2A33" } }],
};

function styleUrl(): string | StyleSpecification {
  if (!config.mapKey) return FALLBACK;
  return `https://maps.geo.${config.region}.amazonaws.com/v2/styles/Monochrome/descriptor?key=${config.mapKey}&color-scheme=Dark`;
}

function glowData(glows: Glow[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: glows.map((g) => ({
      type: "Feature",
      id: g.id,
      properties: { id: g.id, intensity: Math.max(0, Math.min(1, g.intensity)), color: TONE[g.tone] },
      geometry: { type: "Point", coordinates: [g.lon, g.lat] },
    })),
  };
}

function pinData(pins: Pin[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: pins.map((p) => ({
      type: "Feature",
      properties: { id: p.id, kind: p.kind },
      geometry: { type: "Point", coordinates: [p.lon, p.lat] },
    })),
  };
}

export type Area = { lat: number; lon: number; radius_m: number };

function areaData(area?: Area): FeatureCollection {
  if (!area) return { type: "FeatureCollection", features: [] };
  const steps = 64;
  const dLat = area.radius_m / 111_320;
  const dLon = dLat / Math.cos((area.lat * Math.PI) / 180);
  const ring = Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i / steps) * 2 * Math.PI;
    return [area.lon + dLon * Math.cos(t), area.lat + dLat * Math.sin(t)];
  });
  return {
    type: "FeatureCollection",
    features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } }],
  };
}

export function SodiumMap({
  center = config.city.centre,
  zoom = 11,
  glows = [],
  pins = [],
  area,
  onSelect,
  onMapClick,
  label,
  className,
  height,
  cooperative,
  focusKey,
  onMoveEnd,
}: {
  center?: { lat: number; lon: number };
  zoom?: number;
  glows?: Glow[];
  pins?: Pin[];
  area?: Area;
  onSelect?: (id: string) => void;
  onMapClick?: (point: { lat: number; lon: number }) => void;
  label: string;
  className?: string;
  height?: number | string;
  /** Defaults to on for touch screens, where a one-finger swipe should scroll the page, not pan the map. */
  cooperative?: boolean;
  /** Change it to fly back to `center` even when `center` itself has not changed. */
  focusKey?: string | number;
  onMoveEnd?: (center: { lat: number; lon: number }) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const ready = useRef(false);
  const latest = useRef({ glows, pins, area, onSelect, onMapClick, onMoveEnd });
  latest.current = { glows, pins, area, onSelect, onMapClick, onMoveEnd };

  useEffect(() => {
    if (!el.current) return;
    const m = new MlMap({
      container: el.current,
      style: styleUrl(),
      center: [center.lon, center.lat],
      zoom,
      validateStyle: false,
      cooperativeGestures: cooperative ?? window.matchMedia("(pointer: coarse)").matches,
      attributionControl: { compact: true },
    });
    m.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
    m.on("moveend", () => {
      const c = m.getCenter();
      latest.current.onMoveEnd?.({ lat: c.lat, lon: c.lng });
    });
    m.on("load", () => {
      m.addSource("glows", { type: "geojson", data: glowData(latest.current.glows) });
      m.addSource("pins", { type: "geojson", data: pinData(latest.current.pins) });
      m.addSource("area", { type: "geojson", data: areaData(latest.current.area) });
      m.addLayer({
        id: "area-fill",
        type: "fill",
        source: "area",
        paint: { "fill-color": "#F2A541", "fill-opacity": 0.12 },
      });
      m.addLayer({
        id: "area-line",
        type: "line",
        source: "area",
        paint: { "line-color": "#F2A541", "line-width": 1.5, "line-opacity": 0.8 },
      });
      m.addLayer({
        id: "glow-halo",
        type: "circle",
        source: "glows",
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            10,
            ["interpolate", ["linear"], ["get", "intensity"], 0, 10, 1, 34],
            16,
            ["interpolate", ["linear"], ["get", "intensity"], 0, 24, 1, 80],
          ],
          "circle-blur": 1,
          "circle-opacity": ["*", 0.55, ["get", "intensity"]],
        },
      });
      m.addLayer({
        id: "glow-core",
        type: "circle",
        source: "glows",
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            10,
            ["interpolate", ["linear"], ["get", "intensity"], 0, 4, 1, 9],
            16,
            ["interpolate", ["linear"], ["get", "intensity"], 0, 8, 1, 16],
          ],
          "circle-opacity": ["interpolate", ["linear"], ["get", "intensity"], 0, 0.25, 1, 1],
        },
      });
      m.addLayer({
        id: "pins",
        type: "circle",
        source: "pins",
        paint: {
          "circle-radius": ["match", ["get", "kind"], "target", 9, "shelter", 4, 6],
          "circle-color": ["match", ["get", "kind"], "shelter", "#8FA3B0", "you", "#7FB89A", "#F2A541"],
          "circle-stroke-color": "#1E2A33",
          "circle-stroke-width": ["match", ["get", "kind"], "shelter", 1, 2],
        },
      });
      const pick = (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.properties?.id;
        if (id && latest.current.onSelect) latest.current.onSelect(String(id));
      };
      m.on("click", "glow-core", pick);
      m.on("click", "pins", pick);
      m.on("click", (e) => {
        const hit = m.queryRenderedFeatures(e.point, { layers: ["glow-core", "pins"] });
        if (!hit.length) latest.current.onMapClick?.({ lat: e.lngLat.lat, lon: e.lngLat.lng });
      });
      ready.current = true;
    });
    map.current = m;
    return () => {
      ready.current = false;
      m.remove();
      map.current = null;
    };
    // The map is created once; center/zoom changes go through flyTo below.
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready.current) return;
    (m.getSource("glows") as GeoJSONSource | undefined)?.setData(glowData(glows));
    (m.getSource("pins") as GeoJSONSource | undefined)?.setData(pinData(pins));
    (m.getSource("area") as GeoJSONSource | undefined)?.setData(areaData(area));
  }, [glows, pins, area]);

  useEffect(() => {
    map.current?.flyTo({ center: [center.lon, center.lat], zoom, essential: false });
  }, [center.lat, center.lon, zoom, focusKey]);

  return <div ref={el} className={className} role="region" aria-label={label} style={height === undefined ? { minHeight: 240 } : { height }} />;
}
