<?php

namespace App\Services;

use App\Models\DemoEdge;
use App\Models\DemoNode;
use App\Models\Report;
use Illuminate\Support\Collection;

class DemoRoutingService
{
    private const WALKING_SPEED_M_PER_MIN = 75.0; // ~4.5 km/h

    private const HAZARD_CORRIDOR_M = 120.0;

    private const NEAREST_EDGE_TIE_M = 20.0;

    private const HAZARD_PENALTY_M = [
        'low' => 140,
        'medium' => 320,
        'high' => 650,
    ];

    public function __construct(private readonly WalkabilityService $walkabilityService) {}

    public function getGraphNodes(): Collection
    {
        return DemoNode::orderBy('id')->get();
    }

    public function computeRoutes(int $fromNodeId, int $toNodeId): ?array
    {
        $nodes = DemoNode::all()->keyBy('id');
        if (! $nodes->has($fromNodeId) || ! $nodes->has($toNodeId)) {
            return null;
        }

        $edges = DemoEdge::all()->filter(
            fn (DemoEdge $edge) => $nodes->has($edge->from_node_id) && $nodes->has($edge->to_node_id)
        )->values();

        $activeReports = Report::active()
            ->withCount([
                'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
                'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
            ])
            ->get();

        // Assign each active hazard to its closest edge(s) within the corridor so a
        // mid-block hazard does not spill onto a nearby detour edge, while hazards
        // right at a junction (within NEAREST_EDGE_TIE_M) still affect meeting edges.
        $reportsByEdgeId = [];
        foreach ($edges as $edge) {
            $reportsByEdgeId[$edge->id] = [];
        }

        if ($edges->isNotEmpty()) {
            foreach ($activeReports as $report) {
                $distances = [];
                $minDist = INF;

                foreach ($edges as $edge) {
                    $from = $nodes->get($edge->from_node_id);
                    $to = $nodes->get($edge->to_node_id);

                    $dist = $this->pointToSegmentMeters(
                        $report->latitude,
                        $report->longitude,
                        $from->latitude,
                        $from->longitude,
                        $to->latitude,
                        $to->longitude
                    );
                    $distances[$edge->id] = $dist;
                    if ($dist < $minDist) {
                        $minDist = $dist;
                    }
                }

                if ($minDist > self::HAZARD_CORRIDOR_M) {
                    continue;
                }

                $threshold = min(self::HAZARD_CORRIDOR_M, $minDist + self::NEAREST_EDGE_TIE_M);
                foreach ($distances as $edgeId => $dist) {
                    if ($dist <= $threshold) {
                        $reportsByEdgeId[$edgeId][] = $report;
                    }
                }
            }
        }

        // Build undirected adjacency list with vote-weighted hazard penalties.
        $adjacency = [];
        foreach ($nodes as $id => $node) {
            $adjacency[$id] = [];
        }

        foreach ($edges as $edge) {
            $nearReports = collect($reportsByEdgeId[$edge->id] ?? []);

            $penalty = 0.0;
            foreach ($nearReports as $report) {
                $base = self::HAZARD_PENALTY_M[$report->severity] ?? 200;
                $weight = WalkabilityService::voteWeight(
                    (int) ($report->confirms_count ?? 0),
                    (int) ($report->disputes_count ?? 0)
                );
                $penalty += $base * $weight;
            }
            if (! $edge->is_lit) {
                $penalty += 120.0;
            }

            $reportIds = $nearReports->pluck('id')->all();

            $adjacency[$edge->from_node_id][] = [
                'to' => $edge->to_node_id,
                'distance_m' => $edge->distance_m,
                'comfort_cost' => $edge->distance_m + $penalty,
                'report_ids' => $reportIds,
            ];
            $adjacency[$edge->to_node_id][] = [
                'to' => $edge->from_node_id,
                'distance_m' => $edge->distance_m,
                'comfort_cost' => $edge->distance_m + $penalty,
                'report_ids' => $reportIds,
            ];
        }

        $fastest = $this->dijkstra($adjacency, $fromNodeId, $toNodeId, 'distance_m');
        $comfortable = $this->dijkstra($adjacency, $fromNodeId, $toNodeId, 'comfort_cost');

        if (! $fastest || ! $comfortable) {
            return null;
        }

        return [
            'is_demo' => true,
            'demo_label' => 'Données de démonstration',
            'disclaimer' => 'Estimation basée sur les données disponibles',
            'from' => $nodes->get($fromNodeId),
            'to' => $nodes->get($toNodeId),
            'fastest' => $this->formatRoute('fastest', 'Plus rapide', $fastest, $nodes, $activeReports),
            'comfortable' => $this->formatRoute('comfortable', 'Plus confortable', $comfortable, $nodes, $activeReports),
        ];
    }

    private function dijkstra(array $adjacency, int $start, int $goal, string $weightKey): ?array
    {
        $dist = [];
        $prev = [];
        $prevEdge = [];
        $unvisited = [];

        foreach (array_keys($adjacency) as $id) {
            $dist[$id] = INF;
            $unvisited[$id] = true;
        }
        $dist[$start] = 0;

        while (! empty($unvisited)) {
            $current = null;
            $best = INF;
            foreach ($unvisited as $id => $_) {
                if ($dist[$id] < $best) {
                    $best = $dist[$id];
                    $current = $id;
                }
            }

            if ($current === null || $best === INF) {
                break;
            }
            if ($current === $goal) {
                break;
            }

            unset($unvisited[$current]);

            foreach ($adjacency[$current] as $edge) {
                $neighbor = $edge['to'];
                if (! isset($unvisited[$neighbor])) {
                    continue;
                }
                $alt = $dist[$current] + $edge[$weightKey];
                if ($alt < $dist[$neighbor]) {
                    $dist[$neighbor] = $alt;
                    $prev[$neighbor] = $current;
                    $prevEdge[$neighbor] = $edge;
                }
            }
        }

        if ($dist[$goal] === INF) {
            return null;
        }

        $nodeIds = [];
        $distanceM = 0;
        $reportIds = [];
        $cursor = $goal;

        while ($cursor !== $start) {
            $nodeIds[] = $cursor;
            $edge = $prevEdge[$cursor];
            $distanceM += $edge['distance_m'];
            foreach ($edge['report_ids'] as $rid) {
                $reportIds[$rid] = true;
            }
            $cursor = $prev[$cursor];
        }
        $nodeIds[] = $start;
        $nodeIds = array_reverse($nodeIds);

        return [
            'node_ids' => $nodeIds,
            'distance_m' => $distanceM,
            'report_ids' => array_keys($reportIds),
        ];
    }

    private function formatRoute(
        string $key,
        string $label,
        array $result,
        Collection $nodes,
        Collection $activeReports
    ): array {
        $coordinates = collect($result['node_ids'])->map(function (int $id) use ($nodes) {
            $node = $nodes->get($id);

            return [
                'id' => $node->id,
                'name' => $node->name,
                'latitude' => $node->latitude,
                'longitude' => $node->longitude,
            ];
        })->values()->all();

        $routeReports = $activeReports->whereIn('id', $result['report_ids'])->values();
        $scoreData = $this->walkabilityService->scoreReports($routeReports);

        return [
            'type' => $key,
            'label' => $label,
            'distance_m' => $result['distance_m'],
            'estimated_minutes' => $result['distance_m'] === 0
                ? 0
                : (int) max(1, round($result['distance_m'] / self::WALKING_SPEED_M_PER_MIN)),
            'hazards_count' => $routeReports->count(),
            'score' => $scoreData['score'],
            'confidence' => $scoreData['confidence'],
            'coordinates' => $coordinates,
        ];
    }

    private function pointToSegmentMeters(
        float $pLat,
        float $pLng,
        float $aLat,
        float $aLng,
        float $bLat,
        float $bLng
    ): float {
        $refLat = ($aLat + $bLat) / 2.0;
        $metersPerLat = 111320.0;
        $metersPerLng = 111320.0 * max(cos(deg2rad($refLat)), 0.01);

        $bx = ($bLng - $aLng) * $metersPerLng;
        $by = ($bLat - $aLat) * $metersPerLat;
        $px = ($pLng - $aLng) * $metersPerLng;
        $py = ($pLat - $aLat) * $metersPerLat;

        $lenSq = ($bx * $bx) + ($by * $by);
        if ($lenSq <= 0.0) {
            return hypot($px, $py);
        }

        $t = max(0.0, min(1.0, (($px * $bx) + ($py * $by)) / $lenSq));

        return hypot($px - ($t * $bx), $py - ($t * $by));
    }
}