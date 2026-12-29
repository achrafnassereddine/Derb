<?php

namespace Tests\Feature;

use App\Models\DemoEdge;
use App\Models\DemoNode;
use App\Models\Report;
use App\Models\User;
use App\Models\Vote;
use App\Services\DemoRoutingService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RoutingAndScoreTest extends TestCase
{
    use RefreshDatabase;

    public function test_score_with_no_reports_has_low_confidence(): void
    {
        $response = $this->getJson('/api/score?lat=33.5731&lng=-7.5898&radius=1');

        $response->assertStatus(200)
            ->assertJson([
                'reports_count' => 0,
                'has_sufficient_data' => false,
                'disclaimer' => 'Estimation basée sur les données disponibles',
            ]);

        $this->assertLessThanOrEqual(20, $response->json('confidence'));
        $this->assertLessThan(100, $response->json('score'));
    }

    public function test_high_severity_reports_lower_walkability_score(): void
    {
        $user = User::factory()->create();

        $baseline = $this->getJson('/api/score?lat=33.5731&lng=-7.5898&radius=1')->json('score');

        Report::create([
            'user_id' => $user->id,
            'category' => 'broken_sidewalk',
            'severity' => 'high',
            'latitude' => 33.5731,
            'longitude' => -7.5898,
            'status' => 'active',
            'expires_at' => now()->addDays(30),
        ]);

        $oneHazard = $this->getJson('/api/score?lat=33.5731&lng=-7.5898&radius=1')->json('score');
        $this->assertLessThan($baseline, $oneHazard);

        Report::create([
            'user_id' => $user->id,
            'category' => 'construction',
            'severity' => 'high',
            'latitude' => 33.5732,
            'longitude' => -7.5899,
            'status' => 'active',
            'expires_at' => now()->addDays(30),
        ]);

        $response = $this->getJson('/api/score?lat=33.5731&lng=-7.5898&radius=1');

        $response->assertStatus(200)
            ->assertJson(['reports_count' => 2, 'has_sufficient_data' => true]);

        $this->assertLessThan($oneHazard, $response->json('score'));
        $this->assertLessThan(60, $response->json('score'));
        $this->assertGreaterThan(20, $response->json('confidence'));
    }

    public function test_dijkstra_comfortable_route_avoids_active_hazard(): void
    {
        $a = DemoNode::create(['code' => 'a', 'name' => 'A', 'district' => 'Test', 'latitude' => 33.5800, 'longitude' => -7.6200]);
        $b = DemoNode::create(['code' => 'b', 'name' => 'B', 'district' => 'Test', 'latitude' => 33.5800, 'longitude' => -7.6150]);
        $c = DemoNode::create(['code' => 'c', 'name' => 'C', 'district' => 'Test', 'latitude' => 33.5840, 'longitude' => -7.6175]);

        // Direct short edge A -> B (400m) vs longer detour A -> C -> B (350m + 350m = 700m)
        DemoEdge::create(['from_node_id' => $a->id, 'to_node_id' => $b->id, 'distance_m' => 400, 'is_lit' => true]);
        DemoEdge::create(['from_node_id' => $a->id, 'to_node_id' => $c->id, 'distance_m' => 350, 'is_lit' => true]);
        DemoEdge::create(['from_node_id' => $c->id, 'to_node_id' => $b->id, 'distance_m' => 350, 'is_lit' => true]);

        // Place a high-severity hazard directly on the midpoint of A -> B
        $user = User::factory()->create();
        Report::create([
            'user_id' => $user->id,
            'category' => 'construction',
            'severity' => 'high',
            'latitude' => 33.5800,
            'longitude' => -7.6175,
            'status' => 'active',
            'expires_at' => now()->addDays(14),
        ]);

        $response = $this->getJson("/api/routes?from={$a->id}&to={$b->id}");

        $response->assertStatus(200)
            ->assertJson([
                'is_demo' => true,
                'demo_label' => 'Données de démonstration',
                'disclaimer' => 'Estimation basée sur les données disponibles',
            ]);

        $this->assertSame(400, $response->json('fastest.distance_m'));
        $this->assertSame(700, $response->json('comfortable.distance_m'));
        $this->assertSame(1, $response->json('fastest.hazards_count'));
        $this->assertSame(0, $response->json('comfortable.hazards_count'));
        $this->assertGreaterThan($response->json('fastest.score'), $response->json('comfortable.score'));
    }

    public function test_segment_matching_catches_hazard_near_long_edge_end_and_respects_votes(): void
    {
        $a = DemoNode::create(['code' => 'n1', 'name' => 'N1', 'district' => 'Test', 'latitude' => 33.5800, 'longitude' => -7.6300]);
        $b = DemoNode::create(['code' => 'n2', 'name' => 'N2', 'district' => 'Test', 'latitude' => 33.5800, 'longitude' => -7.6200]);
        $c = DemoNode::create(['code' => 'n3', 'name' => 'N3', 'district' => 'Test', 'latitude' => 33.5860, 'longitude' => -7.6250]);

        // Direct long edge A -> B (900m) vs detour A -> C -> B (1150m; extra 250m)
        DemoEdge::create(['from_node_id' => $a->id, 'to_node_id' => $b->id, 'distance_m' => 900, 'is_lit' => true]);
        DemoEdge::create(['from_node_id' => $a->id, 'to_node_id' => $c->id, 'distance_m' => 575, 'is_lit' => true]);
        DemoEdge::create(['from_node_id' => $c->id, 'to_node_id' => $b->id, 'distance_m' => 575, 'is_lit' => true]);

        // Place a medium hazard far from the midpoint (~370m away) but right on segment A -> B
        $owner = User::factory()->create();
        $report = Report::create([
            'user_id' => $owner->id,
            'category' => 'blocked_sidewalk',
            'severity' => 'medium',
            'latitude' => 33.5800,
            'longitude' => -7.6290,
            'status' => 'active',
            'expires_at' => now()->addDays(14),
        ]);

        // Medium penalty (320m) > 250m detour -> comfortable route detours via C.
        $initial = $this->getJson("/api/routes?from={$a->id}&to={$b->id}");
        $initial->assertStatus(200);
        $this->assertSame(1150, $initial->json('comfortable.distance_m'));
        $this->assertSame(0, $initial->json('comfortable.hazards_count'));

        // Heavy disputes reduce medium penalty below 250m -> direct route is preferred again.
        foreach (range(1, 5) as $_) {
            $voter = User::factory()->create();
            Vote::create(['user_id' => $voter->id, 'report_id' => $report->id, 'vote' => 'dispute']);
        }

        $disputed = $this->getJson("/api/routes?from={$a->id}&to={$b->id}");
        $disputed->assertStatus(200);
        $this->assertSame(900, $disputed->json('comfortable.distance_m'));
    }

    public function test_same_node_route_validation_and_service_zero_minutes(): void
    {
        $a = DemoNode::create(['code' => 'same', 'name' => 'Same', 'district' => 'Test', 'latitude' => 33.5800, 'longitude' => -7.6200]);

        $response = $this->getJson("/api/routes?from={$a->id}&to={$a->id}");
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['to']);
        $this->assertSame(
            'Le point de départ et le point d\'arrivée doivent être différents.',
            $response->json('errors.to.0')
        );

        $serviceResult = app(DemoRoutingService::class)->computeRoutes($a->id, $a->id);
        $this->assertNotNull($serviceResult);
        $this->assertSame(0, $serviceResult['fastest']['distance_m']);
        $this->assertSame(0, $serviceResult['fastest']['estimated_minutes']);
    }

    public function test_waypoints_reverse_on_backward_edge_and_match_curved_hazard(): void
    {
        $a = DemoNode::create(['code' => 'w1', 'name' => 'W1', 'district' => 'Test', 'latitude' => 33.5800, 'longitude' => -7.6200]);
        $b = DemoNode::create(['code' => 'w2', 'name' => 'W2', 'district' => 'Test', 'latitude' => 33.5800, 'longitude' => -7.6140]);

        DemoEdge::create([
            'from_node_id' => $a->id,
            'to_node_id' => $b->id,
            'distance_m' => 700,
            'is_lit' => true,
            'waypoints' => [[33.5825, -7.6185], [33.5825, -7.6155]],
        ]);

        // Hazard sits ~278m north of straight chord A->B, directly on the curved waypoint.
        $user = User::factory()->create();
        $report = Report::create([
            'user_id' => $user->id,
            'category' => 'construction',
            'severity' => 'high',
            'latitude' => 33.5825,
            'longitude' => -7.6170,
            'status' => 'active',
            'expires_at' => now()->addDays(14),
        ]);

        $forward = $this->getJson("/api/routes?from={$a->id}&to={$b->id}")->assertStatus(200);
        $this->assertCount(4, $forward->json('fastest.path'));
        $this->assertEqualsWithDelta(-7.6185, $forward->json('fastest.path.1.longitude'), 0.00001);
        $this->assertEqualsWithDelta(-7.6155, $forward->json('fastest.path.2.longitude'), 0.00001);
        $this->assertSame([$report->id], array_column($forward->json('fastest.hazards'), 'id'));

        $reverse = $this->getJson("/api/routes?from={$b->id}&to={$a->id}")->assertStatus(200);
        $this->assertCount(4, $reverse->json('fastest.path'));
        $this->assertEqualsWithDelta(-7.6155, $reverse->json('fastest.path.1.longitude'), 0.00001);
        $this->assertEqualsWithDelta(-7.6185, $reverse->json('fastest.path.2.longitude'), 0.00001);
    }

    public function test_seeded_demo_corridor_returns_diverging_routes_with_waypoints(): void
    {
        $this->seed(DatabaseSeeder::class);

        $from = DemoNode::where('code', 'mohammed_v')->firstOrFail();
        $to = DemoNode::where('code', 'marche_central')->firstOrFail();

        $res = $this->getJson("/api/routes?from={$from->id}&to={$to->id}")->assertStatus(200);

        $this->assertGreaterThan(
            count($res->json('fastest.coordinates')),
            count($res->json('fastest.path'))
        );
        $this->assertGreaterThan(
            $res->json('fastest.distance_m'),
            $res->json('comfortable.distance_m')
        );
        $this->assertGreaterThan(
            $res->json('comfortable.hazards_count'),
            $res->json('fastest.hazards_count')
        );
        $this->assertNotEmpty($res->json('fastest.hazards'));
    }
}