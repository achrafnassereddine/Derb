<?php

namespace Tests\Feature;

use App\Models\DemoEdge;
use App\Models\DemoNode;
use App\Models\Report;
use App\Models\User;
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

        Report::create([
            'user_id' => $user->id,
            'category' => 'broken_sidewalk',
            'severity' => 'high',
            'latitude' => 33.5731,
            'longitude' => -7.5898,
            'status' => 'active',
            'expires_at' => now()->addDays(30),
        ]);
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
    }
}
