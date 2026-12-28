import Link from "next/link";
import { countryName } from "@/lib/geo/names";
import { MAP_HEIGHT, MAP_WIDTH, worldMap } from "@/lib/geo/world";

// Sequential blue, light to dark: fewer to more visitors.
const STEPS = ["#cce3fd", "#84b9f3", "#338ced", "#1b64be", "#0e3d7e"];
const NO_DATA = "#f4f4f5";

function step(count: number, max: number) {
  // Square root spreads small counts out, so one big country doesn't wash out the rest.
  const i = Math.ceil(Math.sqrt(count / max) * STEPS.length) - 1;
  return STEPS[Math.min(STEPS.length - 1, Math.max(0, i))];
}

export type MapMode = "online" | "30d";

export function WorldMap({
  counts,
  mode,
  unit,
  basePath,
}: {
  basePath: string;
  counts: Record<string, number>;
  mode: MapMode;
  unit: string;
}) {
  const { shapes, dots } = worldMap();
  const max = Math.max(1, ...Object.values(counts));
  const label = (n: number) => `${n.toLocaleString()} ${unit}`;
  const smallWithVisits = Object.keys(counts)
    .map((code) => dots.get(code))
    .filter((d) => d !== undefined);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-zinc-200 p-0.5 text-sm">
          {(
            [
              ["online", "Online now"],
              ["30d", "Last 30 days"],
            ] as const
          ).map(([m, text]) => (
            <Link
              key={m}
              href={m === "online" ? basePath : `${basePath}?map=${m}`}
              scroll={false}
              replace
              className={`rounded px-3 py-1 ${
                mode === m ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              {text}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <span>Fewer</span>
          <span className="flex gap-0.5">
            {STEPS.map((c) => (
              <span key={c} className="h-3 w-5 rounded-sm" style={{ background: c }} />
            ))}
          </span>
          <span>More (max {label(max)})</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        className="h-auto w-full"
        role="img"
        aria-label={`World map of visitors by country, ${mode === "online" ? "online now" : "last 30 days"}`}
      >
        {shapes.map((s, i) => {
          const n = counts[s.code] ?? 0;
          return (
            <path
              key={`${s.code}-${i}`}
              d={s.d}
              fill={n > 0 ? step(n, max) : NO_DATA}
              stroke="#ffffff"
              strokeWidth={0.6}
              className="transition-opacity hover:opacity-80"
            >
              <title>
                {(s.code ? countryName(s.code) : s.name) + (n > 0 ? `: ${label(n)}` : "")}
              </title>
            </path>
          );
        })}
        {/* Countries too small to see on this map get a dot when they have visitors. */}
        {smallWithVisits.map((d) => {
          const n = counts[d.code];
          return (
            <circle
              key={d.code}
              cx={d.x}
              cy={d.y}
              r={5}
              fill={step(n, max)}
              stroke="#ffffff"
              strokeWidth={1.5}
            >
              <title>{`${countryName(d.code)}: ${label(n)}`}</title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}
