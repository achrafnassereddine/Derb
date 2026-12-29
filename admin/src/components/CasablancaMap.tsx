import { useMemo, useState } from 'react';
import {
  CATEGORY_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  type MapPayload,
  type MapReport,
} from '../types';

interface Props {
  data: MapPayload;
  selectedId: number | null;
  onSelect: (id: number) => void;
}

const WIDTH = 920;
const HEIGHT = 520;
const PAD = 54;

function severityColor(sev: string): string {
  if (sev === 'high') return 'var(--danger)';
  if (sev === 'medium') return 'var(--warning)';
  return 'var(--primary)';
}

export function CasablancaMap({ data, selectedId, onSelect }: Props) {
  const [hovered, setHovered] = useState<{ report: MapReport; x: number; y: number } | null>(null);

  const proj = useMemo(() => {
    const lats: number[] = [];
    const lngs: number[] = [];

    for (const n of data.nodes) {
      lats.push(n.latitude);
      lngs.push(n.longitude);
    }
    for (const r of data.reports) {
      lats.push(r.latitude);
      lngs.push(r.longitude);
    }
    for (const e of data.edges) {
      for (const wp of e.waypoints ?? []) {
        lats.push(wp[0]);
        lngs.push(wp[1]);
      }
    }

    const minLat = lats.length ? Math.min(...lats) - 0.004 : 33.562;
    const maxLat = lats.length ? Math.max(...lats) + 0.004 : 33.606;
    const minLng = lngs.length ? Math.min(...lngs) - 0.005 : -7.64;
    const maxLng = lngs.length ? Math.max(...lngs) + 0.005 : -7.584;

    const midLat = (minLat + maxLat) / 2;
    const cosLat = Math.cos((midLat * Math.PI) / 180);
    const spanX = Math.max(0.008, (maxLng - minLng) * cosLat);
    const spanY = Math.max(0.008, maxLat - minLat);

    const innerW = WIDTH - PAD * 2;
    const innerH = HEIGHT - PAD * 2;
    const scale = Math.min(innerW / spanX, innerH / spanY);
    const offsetX = PAD + (innerW - spanX * scale) / 2;
    const offsetY = PAD + (innerH - spanY * scale) / 2;

    return {
      toXY(lat: number, lng: number) {
        return {
          x: offsetX + (lng - minLng) * cosLat * scale,
          y: offsetY + (maxLat - lat) * scale,
        };
      },
      nodeById: new Map(data.nodes.map((n) => [n.id, n])),
    };
  }, [data]);

  const edgeLines = useMemo(() => {
    return data.edges
      .map((edge) => {
        const from = proj.nodeById.get(edge.from_node_id);
        const to = proj.nodeById.get(edge.to_node_id);
        if (!from || !to) return null;
        const pts = [
          [from.latitude, from.longitude],
          ...(edge.waypoints ?? []),
          [to.latitude, to.longitude],
        ]
          .map(([lat, lng]) => {
            const p = proj.toXY(lat, lng);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        return { id: edge.id, points: pts, isLit: edge.is_lit };
      })
      .filter((x): x is { id: number; points: string; isLit: boolean } => x !== null);
  }, [data.edges, proj]);

  return (
    <div className="spatial-wrap">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="spatial-svg"
        role="img"
        aria-label="Carte schématique des corridors piétons de Casablanca et signalements"
      >
        <defs>
          <pattern id="grid-pat" width="46" height="46" patternUnits="userSpaceOnUse">
            <path d="M 46 0 L 0 0 0 46" fill="none" stroke="var(--map-grid)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={WIDTH} height={HEIGHT} fill="var(--map-bg)" />
        <rect width={WIDTH} height={HEIGHT} fill="url(#grid-pat)" />

        {/* Demo corridors following street waypoints */}
        {edgeLines.map((line) => (
          <polyline
            key={`edge-${line.id}`}
            points={line.points}
            fill="none"
            stroke={line.isLit ? 'var(--map-edge)' : 'var(--danger)'}
            strokeOpacity={line.isLit ? 0.72 : 0.42}
            strokeWidth={3.5}
            strokeDasharray={line.isLit ? undefined : '7 6'}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* Demo landmark nodes */}
        {data.nodes.map((node) => {
          const p = proj.toXY(node.latitude, node.longitude);
          return (
            <g key={`node-${node.id}`}>
              <circle cx={p.x} cy={p.y} r={4.5} fill="var(--surface)" stroke="var(--map-node)" strokeWidth={2} />
              <text
                x={p.x + 8}
                y={p.y + 4}
                className="spatial-node-label"
              >
                {node.name}
              </text>
            </g>
          );
        })}

        {/* Report pins */}
        {data.reports.map((report) => {
          const p = proj.toXY(report.latitude, report.longitude);
          const color = report.status === 'resolved' ? 'var(--text-subtle)' : severityColor(report.severity);
          const isSelected = report.id === selectedId;
          const isDisputed = report.disputes_count > 0;
          const baseRadius = report.severity === 'high' ? 8.5 : report.severity === 'medium' ? 7.5 : 6.5;
          const pinLabel = `Signalement #${report.id}, ${CATEGORY_LABELS[report.category] ?? report.category}, gravité ${SEVERITY_LABELS[report.severity] ?? report.severity}`;

          return (
            <g
              key={`rep-${report.id}`}
              className="spatial-pin"
              role="button"
              tabIndex={0}
              aria-label={pinLabel}
              style={{ opacity: report.is_expired || report.status !== 'active' ? 0.65 : 1 }}
              onClick={() => onSelect(report.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(report.id);
                }
              }}
              onMouseEnter={() => setHovered({ report, x: p.x, y: p.y })}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered({ report, x: p.x, y: p.y })}
              onBlur={() => setHovered(null)}
            >
              {(isSelected || isDisputed) && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={baseRadius + 6}
                  fill={color}
                  fillOpacity={isSelected ? 0.28 : 0.16}
                  stroke={color}
                  strokeWidth={isSelected ? 2 : 1}
                  strokeDasharray={isDisputed && !isSelected ? '3 2' : undefined}
                />
              )}
              <circle
                cx={p.x}
                cy={p.y}
                r={baseRadius}
                fill={color}
                stroke="#ffffff"
                strokeWidth={2}
              />
            </g>
          );
        })}
      </svg>

      {hovered && (() => {
        const xPct = (hovered.x / WIDTH) * 100;
        const yPct = (hovered.y / HEIGHT) * 100;
        const alignRight = xPct > 62;
        const showBelow = yPct < 24;
        return (
          <div
            className="spatial-tooltip"
            style={{
              left: `${Math.min(96, Math.max(4, xPct))}%`,
              top: `${Math.min(94, Math.max(6, yPct))}%`,
              transform: `translate(${alignRight ? 'calc(-100% - 12px)' : '12px'}, ${showBelow ? '12px' : 'calc(-100% - 12px)'})`,
            }}
          >
            <strong>
              #{hovered.report.id} · {CATEGORY_LABELS[hovered.report.category] ?? hovered.report.category}
            </strong>
            <div className="spatial-tooltip-meta">
              {SEVERITY_LABELS[hovered.report.severity] ?? hovered.report.severity} ·{' '}
              {hovered.report.is_expired ? 'Expiré' : STATUS_LABELS[hovered.report.status]}
            </div>
            <div className="spatial-tooltip-meta">
              +{hovered.report.confirms_count} / -{hovered.report.disputes_count} · {hovered.report.user_name}
            </div>
          </div>
        );
      })()}

      <div className="spatial-legend">
        <span className="legend-item"><i style={{ background: 'var(--danger)' }} />Élevée</span>
        <span className="legend-item"><i style={{ background: 'var(--warning)' }} />Modérée</span>
        <span className="legend-item"><i style={{ background: 'var(--primary)' }} />Faible</span>
        <span className="legend-item"><i style={{ background: 'var(--text-subtle)' }} />Résolu / inactif</span>
        <span className="legend-item"><span className="legend-line" />Éclairé</span>
        <span className="legend-item"><span className="legend-line legend-line-dashed" />Peu éclairé</span>
        <span className="legend-note">Données de démonstration · Corridors Casablanca</span>
      </div>
    </div>
  );
}