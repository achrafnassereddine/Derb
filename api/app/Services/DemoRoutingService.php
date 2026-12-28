<?php

namespace App\Services;

use App\Models\DemoEdge;
use App\Models\DemoNode;
use App\Models\Report;
use Illuminate\Support\Collection;

class DemoRoutingService
{
    private const WALKING_SPEED_M_PER_MIN = 75.0; // ~4.5 km/h

    private const HAZARD_RADIUS_M = 220.0;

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

        $edges = DemoEdge::all();
        $activeReports = Report::active()
            ->withCount([
                'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
                'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
            ])
            ->get();

        // Build undirected adjacency list with precomputed hazard penalties per edge.
        $adjacency = [];
        foreach ($nodes as $id => $node) {
            $adjacency[$id] = [];
        }

        foreach ($edges as $edge) {
            $from = $nodes->get($edge->from_node_id);
            $to = $nodes->get($edge->to_node_id);
            if (! $from || ! $to) {
                continue;
            }

            $midLat = ($from->latitude + $to->latitude) / 2;
            $midLng = ($from->longitude + $to->longitude) / 2;

            $nearReports = $activeReports->filter(
                fn (Report $r) => $this->haversineMeters($midLat, $midLng, $r->latitude, $r->longitude) <= self::HAZARD_RADIUS_M
            );

            $penalty = 0;
            foreach ($nearReports as $report) {
                $penalty += self::HAZARD_PENALTY_M[$report->severity] ?? 200;
            }
            if (! $edge->is_lit) {
                $penalty += 120;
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
            'estimated_minutes' => (int) max(1, round($result['distance_m'] / self::WALKING_SPEED_M_PER_MIN)),
            'hazards_count' => $routeReports->count(),
            'score' => $scoreData['score'],
            'confidence' => $scoreData['confidence'],
            'coordinates' => $coordinates,
        ];
    }

    private function haversineMeters(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $earthRadius = 6371000.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;

        return 2 * $earthRadius * asin(min(1.0, sqrt($a)));
    }
}
