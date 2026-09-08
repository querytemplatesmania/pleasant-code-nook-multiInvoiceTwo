import type { TemplateVariant } from "./templates";
import { TEMPLATES } from "./templates";
import { cn } from "@/lib/utils";

/**
 * Small SVG mock of a template's layout. Uses the variant's accent color,
 * header style, and table style to draw a recognizable schematic. Cheap to
 * render — no PDF engine involved — so safe for grids and dropdowns.
 */
export function TemplateThumbnail({
  variant,
  className,
}: {
  variant: TemplateVariant;
  className?: string;
}) {
  const a = variant.accent;
  const serif = variant.font === "Times-Roman";
  const W = 120;
  const H = 160;
  // Header regions per style
  const header = variant.header;
  const isLeft = header === "left-sidebar";
  const isRight = header === "right-sidebar";
  const isBanner = header === "banner";
  const isBoxed = header === "boxed";
  const isStacked = header === "stacked";
  const isSerif = header === "serif";

  const bodyX = isLeft ? 36 : 10;
  const bodyW = isLeft || isRight ? W - 46 : W - 20;
  const bodyY = isBanner ? 34 : isBoxed ? 42 : isStacked || isSerif ? 40 : 30;

  const rows = variant.table === "striped"
    ? ["#eef2f7", "transparent", "#eef2f7", "transparent", "#eef2f7"]
    : variant.table === "grid"
      ? ["transparent", "transparent", "transparent", "transparent", "transparent"]
      : ["transparent", "transparent", "transparent", "transparent", "transparent"];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={cn("block h-full w-full", className)}
      role="img"
      aria-label={`${variant.label} template preview`}
    >
      {/* Page */}
      <rect x={0} y={0} width={W} height={H} fill="#ffffff" stroke="#e5e7eb" strokeWidth={1} rx={4} />

      {/* Sidebar */}
      {isLeft && <rect x={0} y={0} width={30} height={H} fill={a} opacity={0.9} rx={4} />}
      {isRight && <rect x={W - 30} y={0} width={30} height={H} fill={a} opacity={0.9} rx={4} />}

      {/* Banner */}
      {isBanner && <rect x={0} y={0} width={W} height={24} fill={a} rx={4} />}

      {/* Boxed header */}
      {isBoxed && <rect x={8} y={8} width={W - 16} height={28} fill="none" stroke={a} strokeWidth={1.2} rx={2} />}

      {/* Serif top rule */}
      {isSerif && <line x1={10} y1={30} x2={W - 10} y2={30} stroke={a} strokeWidth={0.8} />}

      {/* Company name / title */}
      <rect
        x={isLeft ? 36 : isRight ? 10 : 10}
        y={isBanner ? 8 : isBoxed ? 14 : 10}
        width={isSerif ? W - 20 : 60}
        height={isSerif ? 4 : 6}
        rx={1}
        fill={isBanner ? "#ffffff" : a}
      />
      <rect
        x={isLeft ? 36 : isRight ? 10 : 10}
        y={isBanner ? 18 : isBoxed ? 24 : 20}
        width={40}
        height={3}
        rx={1}
        fill={isBanner ? "#ffffff" : "#9ca3af"}
        opacity={isBanner ? 0.9 : 1}
      />

      {/* Bill-to block */}
      <rect x={bodyX} y={bodyY} width={bodyW * 0.55} height={3} rx={1} fill="#9ca3af" />
      <rect x={bodyX} y={bodyY + 6} width={bodyW * 0.35} height={3} rx={1} fill="#d1d5db" />
      <rect x={bodyX} y={bodyY + 12} width={bodyW * 0.45} height={3} rx={1} fill="#d1d5db" />

      {/* Table */}
      <rect x={bodyX} y={bodyY + 22} width={bodyW} height={6} fill={a} opacity={variant.table === "minimal" ? 0 : 0.15} />
      <line x1={bodyX} y1={bodyY + 28} x2={bodyX + bodyW} y2={bodyY + 28} stroke={a} strokeWidth={variant.table === "minimal" ? 0.4 : 0.8} />
      {rows.map((fill, i) => {
        const y = bodyY + 30 + i * (variant.compact ? 6 : 8);
        return (
          <g key={i}>
            {fill !== "transparent" && (
              <rect x={bodyX} y={y - 1} width={bodyW} height={variant.compact ? 6 : 8} fill={fill} />
            )}
            <rect x={bodyX + 2} y={y + 1} width={bodyW * 0.5} height={2} rx={1} fill="#9ca3af" />
            <rect x={bodyX + bodyW - 18} y={y + 1} width={16} height={2} rx={1} fill="#9ca3af" />
            {variant.table === "grid" && (
              <line x1={bodyX} y1={y + (variant.compact ? 5 : 7)} x2={bodyX + bodyW} y2={y + (variant.compact ? 5 : 7)} stroke="#e5e7eb" strokeWidth={0.4} />
            )}
          </g>
        );
      })}

      {/* Totals */}
      <rect x={bodyX + bodyW - 40} y={H - 28} width={40} height={3} rx={1} fill="#9ca3af" />
      <rect x={bodyX + bodyW - 40} y={H - 22} width={40} height={4} rx={1} fill={a} />

      {/* Font hint dot */}
      <circle cx={W - 6} cy={H - 6} r={2} fill={serif ? "#7f1d1d" : a} opacity={0.6} />
    </svg>
  );
}

export function TemplatePicker({
  value,
  onChange,
  includeDefault = false,
  className,
}: {
  value: string;
  onChange: (id: string) => void;
  includeDefault?: boolean;
  className?: string;
}) {
  const items: Array<{ id: string; label: string; variant?: TemplateVariant }> = [];
  if (includeDefault) items.push({ id: "__default", label: "Company default" });
  for (const t of Object.values(TEMPLATES)) items.push({ id: t.id, label: t.label, variant: t });

  return (
    <div
      className={cn(
        "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3",
        className,
      )}
      role="radiogroup"
    >
      {items.map((it) => {
        const selected = value === it.id;
        return (
          <button
            key={it.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(it.id)}
            className={cn(
              "group flex flex-col items-stretch gap-1.5 rounded-md border bg-card p-2 text-left transition",
              "hover:border-primary/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selected ? "border-primary ring-2 ring-primary/40" : "border-border",
            )}
          >
            <div className="aspect-[3/4] w-full overflow-hidden rounded-sm bg-white shadow-sm">
              {it.variant ? (
                <TemplateThumbnail variant={it.variant} />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[10px] text-muted-foreground">
                  Company<br />default
                </div>
              )}
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-xs font-medium">{it.label}</span>
              {selected && <span className="text-[10px] text-primary">●</span>}
            </div>
          </button>
        );
      })}
    </div>
  );
}
