<?php

namespace Tests\Feature;

use App\Models\Report;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminModerationTest extends TestCase
{
    use RefreshDatabase;

    public function test_non_admin_cannot_access_admin_endpoints(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->getJson('/api/admin/stats')->assertStatus(403);
        $this->getJson('/api/admin/reports')->assertStatus(403);
    }

    public function test_admin_can_view_stats_and_moderate_report(): void
    {
        $admin = User::factory()->create();
        $admin->is_admin = true;
        $admin->save();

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
            ->assertJsonPath('totals.active_reports', 1);

        $this->patchJson("/api/admin/reports/{$report->id}", ['status' => 'resolved'])
            ->assertStatus(200)
            ->assertJsonPath('status', 'resolved');

        $this->assertDatabaseHas('reports', [
            'id' => $report->id,
            'status' => 'resolved',
        ]);
    }
}
