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

        // Precompute full polyline points (from -> waypoints -> to) for each edge.
        $edgePolylines = [];
        foreach ($edges as $edge) {
            $from = $nodes->get($edge->from_node_id);
            $to = $nodes->get($edge->to_node_id);
            $waypoints = $this->normalizeWaypoints($edge->waypoints);

            $edgePolylines[$edge->id] = array_merge(
                [[$from->latitude, $from->longitude]],
                $waypoints,
                [[$to->latitude, $to->longitude]]
            );
        }

        // Assign each active hazard to its closest edge polyline(s) within the corridor so a
        // mid-block hazard does not spill onto a nearby detour edge, while hazards right at a
        // junction (within NEAREST_EDGE_TIE_M) still affect meeting edges.
        $reportsByEdgeId = [];
        foreach ($edges as $edge) {
            $reportsByEdgeId[$edge->id] = [];
        }

        if ($edges->isNotEmpty()) {
            foreach ($activeReports as $report) {
                $distances = [];
                $minDist = INF;

                foreach ($edges as $edge) {
                    $dist = $this->pointToPolylineMeters(
                        $report->latitude,
                        $report->longitude,
                        $edgePolylines[$edge->id]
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

        // Build undirected adjacency list with vote-weighted hazard penalties and oriented waypoints.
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
            $waypoints = $this->normalizeWaypoints($edge->waypoints);

            $adjacency[$edge->from_node_id][] = [
                'to' => $edge->to_node_id,
                'distance_m' => $edge->distance_m,
                'comfort_cost' => $edge->distance_m + $penalty,
                'report_ids' => $reportIds,
                'waypoints' => $waypoints,
            ];
            $adjacency[$edge->to_node_id][] = [
                'to' => $edge->from_node_id,
                'distance_m' => $edge->distance_m,
                'comfort_cost' => $edge->distance_m + $penalty,
                'report_ids' => $reportIds,
                'waypoints' => array_reverse($waypoints),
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
        $edgesUsed = [];
        $distanceM = 0;
        $reportIds = [];
        $cursor = $goal;

        while ($cursor !== $start) {
            $nodeIds[] = $cursor;
            $edge = $prevEdge[$cursor];
            $edgesUsed[] = $edge;
            $distanceM += $edge['distance_m'];
            foreach ($edge['report_ids'] as $rid) {
                $reportIds[$rid] = true;
            }
            $cursor = $prev[$cursor];
        }
        $nodeIds[] = $start;
        $nodeIds = array_reverse($nodeIds);
        $edgesUsed = array_reverse($edgesUsed);

        return [
            'node_ids' => $nodeIds,
            'edges_used' => $edgesUsed,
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

        $path = [];
        $firstNode = $nodes->get($result['node_ids'][0]);
        $path[] = [
            'latitude' => $firstNode->latitude,
            'longitude' => $firstNode->longitude,
        ];

        foreach ($result['edges_used'] as $edge) {
            foreach ($edge['waypoints'] as [$lat, $lng]) {
                $path[] = [
                    'latitude' => $lat,
                    'longitude' => $lng,
                ];
            }
            $nextNode = $nodes->get($edge['to']);
            $path[] = [
                'latitude' => $nextNode->latitude,
                'longitude' => $nextNode->longitude,
            ];
        }

        $routeReports = $activeReports->whereIn('id', $result['report_ids'])->values();
        $scoreData = $this->walkabilityService->scoreReports($routeReports);

        $hazards = $routeReports->map(fn (Report $report) => [
            'id' => $report->id,
            'category' => $report->category,
            'severity' => $report->severity,
            'latitude' => $report->latitude,
            'longitude' => $report->longitude,
            'confirms_count' => (int) ($report->confirms_count ?? 0),
            'disputes_count' => (int) ($report->disputes_count ?? 0),
        ])->values()->all();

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
            'path' => $path,
            'hazards' => $hazards,
        ];
    }

    /**
     * @return array<int, array{0: float, 1: float}>
     */
    private function normalizeWaypoints(mixed $raw): array
    {
        if (! is_array($raw)) {
            return [];
        }

        $out = [];
        foreach ($raw as $pt) {
            if (is_array($pt) && isset($pt[0], $pt[1]) && is_numeric($pt[0]) && is_numeric($pt[1])) {
                $out[] = [(float) $pt[0], (float) $pt[1]];
            } elseif (is_array($pt) && isset($pt['latitude'], $pt['longitude']) && is_numeric($pt['latitude']) && is_numeric($pt['longitude'])) {
                $out[] = [(float) $pt['latitude'], (float) $pt['longitude']];
            }
        }

        return $out;
    }

    /**
     * @param  array<int, array{0: float, 1: float}>  $points
     */
    private function pointToPolylineMeters(float $pLat, float $pLng, array $points): float
    {
        $count = count($points);
        if ($count === 0) {
            return INF;
        }
        if ($count === 1) {
            return $this->pointToSegmentMeters($pLat, $pLng, $points[0][0], $points[0][1], $points[0][0], $points[0][1]);
        }

        $min = INF;
        for ($i = 0; $i < $count - 1; $i++) {
            $d = $this->pointToSegmentMeters(
                $pLat,
                $pLng,
                $points[$i][0],
                $points[$i][1],
                $points[$i + 1][0],
                $points[$i + 1][1]
            );
            if ($d < $min) {
                $min = $d;
            }
        }

        return $min;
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