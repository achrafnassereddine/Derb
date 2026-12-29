<?php

namespace Tests\Feature;

use App\Models\Report;
use App\Models\User;
use App\Models\Vote;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminModerationTest extends TestCase
{
    use RefreshDatabase;

    private function createAdmin(): User
    {
        $admin = User::factory()->create();
        $admin->is_admin = true;
        $admin->save();

        return $admin;
    }

    public function test_non_admin_cannot_access_admin_endpoints(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->getJson('/api/admin/stats')->assertStatus(403);
        $this->getJson('/api/admin/reports')->assertStatus(403);
        $this->getJson('/api/admin/map')->assertStatus(403);
        $this->get('/api/admin/reports/export')->assertStatus(403);
        $this->postJson('/api/admin/reports/bulk', ['ids' => [1], 'action' => 'resolve'])->assertStatus(403);
    }

    public function test_admin_can_view_stats_and_moderate_report(): void
    {
        $admin = $this->createAdmin();
        $reporter = User::factory()->create();
        $report = Report::create([
            'user_id' => $reporter->id,
            'category' => 'broken_sidewalk',
            'severity' => 'high',
            'latitude' => 33.5883,
            'longitude' => -7.6322,
            'status' => 'active',
            'expires_at' => now()->addDays(30),
        ]);

        Sanctum::actingAs($admin);

        $this->getJson('/api/admin/stats')
            ->assertStatus(200)
            ->assertJsonPath('totals.reports', 1)
            ->assertJsonPath('totals.active_reports', 1)
            ->assertJsonPath('totals.expired_reports', 0)
            ->assertJsonCount(14, 'trend_14d');

        $this->patchJson("/api/admin/reports/{$report->id}", ['status' => 'resolved'])
            ->assertStatus(200)
            ->assertJsonPath('status', 'resolved');

        $this->assertDatabaseHas('reports', [
            'id' => $report->id,
            'status' => 'resolved',
        ]);
        $this->assertDatabaseHas('moderation_logs', [
            'report_id' => $report->id,
            'admin_id' => $admin->id,
            'action' => 'status_changed',
            'from_value' => 'active',
            'to_value' => 'resolved',
        ]);
    }

    public function test_filters_separate_active_expired_disputed_and_search(): void
    {
        $admin = $this->createAdmin();
        $reporter = User::factory()->create(['name' => 'Salma Benali']);
        $voter = User::factory()->create();

        $active = Report::create([
            'user_id' => $reporter->id,
            'category' => 'construction',
            'severity' => 'high',
            'note' => 'Chantier boulevard Anfa',
            'latitude' => 33.5883,
            'longitude' => -7.6322,
            'status' => 'active',
            'expires_at' => now()->addDays(10),
        ]);

        $expired = Report::create([
            'user_id' => $reporter->id,
            'category' => 'parked_car',
            'severity' => 'low',
            'note' => 'Ancien obstacle',
            'latitude' => 33.5900,
            'longitude' => -7.6200,
            'status' => 'active',
            'expires_at' => now()->subDays(2),
        ]);

        Vote::create(['user_id' => $voter->id, 'report_id' => $active->id, 'vote' => 'dispute']);

        Sanctum::actingAs($admin);

        $this->getJson('/api/admin/stats')
            ->assertStatus(200)
            ->assertJsonPath('totals.active_reports', 1)
            ->assertJsonPath('totals.expired_reports', 1)
            ->assertJsonPath('totals.disputed_active', 1);

        $this->getJson('/api/admin/reports?status=active')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $active->id);

        $this->getJson('/api/admin/reports?status=expired')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $expired->id);

        $this->getJson('/api/admin/reports?disputed=1&q=salma')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $active->id);

        $this->getJson('/api/admin/reports?sort=most_disputed')
            ->assertStatus(200)
            ->assertJsonPath('data.0.id', $active->id);
    }

    public function test_severity_extend_trash_restore_and_bulk_moderation(): void
    {
        $admin = $this->createAdmin();
        $reporter = User::factory()->create();

        $r1 = Report::create([
            'user_id' => $reporter->id,
            'category' => 'blocked_sidewalk',
            'severity' => 'low',
            'latitude' => 33.5880,
            'longitude' => -7.6200,
            'status' => 'active',
            'expires_at' => now()->addDays(2),
        ]);
        $r2 = Report::create([
            'user_id' => $reporter->id,
            'category' => 'no_ramp',
            'severity' => 'medium',
            'latitude' => 33.5890,
            'longitude' => -7.6210,
            'status' => 'active',
            'expires_at' => now()->addDays(5),
        ]);

        Sanctum::actingAs($admin);

        $this->patchJson("/api/admin/reports/{$r1->id}", [
            'severity' => 'high',
            'extend_days' => 14,
            'moderation_note' => 'Vérifié sur le terrain',
        ])
            ->assertStatus(200)
            ->assertJsonPath('severity', 'high')
            ->assertJsonCount(2, 'moderation_logs');

        $this->deleteJson("/api/admin/reports/{$r1->id}")->assertStatus(200);
        $this->assertSoftDeleted('reports', ['id' => $r1->id]);

        $this->getJson('/api/admin/reports?status=trashed')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $r1->id);

        $this->postJson("/api/admin/reports/{$r1->id}/restore")
            ->assertStatus(200)
            ->assertJsonPath('id', $r1->id);

        $this->postJson('/api/admin/reports/bulk', [
            'ids' => [$r1->id, $r2->id],
            'action' => 'dismiss',
            'note' => 'Lot de test',
        ])
            ->assertStatus(200)
            ->assertJsonPath('updated', 2)
            ->assertJsonPath('skipped', 0);

        $this->assertDatabaseHas('reports', ['id' => $r1->id, 'status' => 'dismissed']);
        $this->assertDatabaseHas('reports', ['id' => $r2->id, 'status' => 'dismissed']);
    }

    public function test_csv_export_neutralizes_formulas_and_map_endpoint_returns_graph(): void
    {
        $this->seed(DatabaseSeeder::class);
        $admin = $this->createAdmin();

        Report::create([
            'user_id' => $admin->id,
            'category' => 'broken_sidewalk',
            'severity' => 'medium',
            'note' => '=SUM(A1:A2)',
            'latitude' => 33.5883,
            'longitude' => -7.6322,
            'status' => 'active',
            'expires_at' => now()->addDays(14),
        ]);

        Sanctum::actingAs($admin);

        $csvRes = $this->get('/api/admin/reports/export?severity=medium');
        $csvRes->assertStatus(200);
        $this->assertStringContainsString('text/csv', (string) $csvRes->headers->get('content-type'));
        $content = $csvRes->streamedContent();
        $this->assertStringContainsString("'=SUM(A1:A2)", $content);
        $this->assertStringContainsString('-7.6322', $content);

        $this->getJson('/api/admin/map')
            ->assertStatus(200)
            ->assertJsonCount(10, 'nodes')
            ->assertJsonCount(15, 'edges');
    }
}