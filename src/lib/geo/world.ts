import { geoEqualEarth, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import countries from "i18n-iso-countries";
import world from "world-atlas/countries-110m.json";
import smallCountries from "./small-countries.json";

export const MAP_WIDTH = 960;
export const MAP_HEIGHT = 470;

export type CountryShape = { code: string; name: string; d: string };
export type CountryDot = { code: string; x: number; y: number };

// Map features without an ISO numeric id, matched by name.
const BY_NAME: Record<string, string> = { Kosovo: "XK" };

let cache: { shapes: CountryShape[]; dots: Map<string, CountryDot> } | null = null;

/** Country outlines (projected to SVG paths) and dots for tiny countries. Built once. */
export function worldMap() {
  if (cache) return cache;
  const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  const fc = feature(topo, topo.objects.countries);
  // Leave out Antarctica: it takes a lot of room and has no visitors.
  fc.features = fc.features.filter((f) => f.id !== "010");

  const projection = geoEqualEarth().fitSize([MAP_WIDTH, MAP_HEIGHT], fc);
  const path = geoPath(projection).digits(1);

  const shapes: CountryShape[] = [];
  for (const f of fc.features) {
    const code =
      (f.id ? countries.numericToAlpha2(String(f.id)) : undefined) ??
      BY_NAME[f.properties.name] ??
      "";
    const d = path(f);
    if (d) shapes.push({ code, name: f.properties.name, d });
  }

  const dots = new Map<string, CountryDot>();
  for (const [code, lonLat] of Object.entries(
    smallCountries as unknown as Record<string, [number, number]>,
  )) {
    const p = projection(lonLat);
    if (p) dots.set(code, { code, x: Math.round(p[0] * 10) / 10, y: Math.round(p[1] * 10) / 10 });
  }

  cache = { shapes, dots };
  return cache;
}
