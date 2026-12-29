<?php

namespace Tests\Feature;

use App\Models\Report;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SecurityAndReliabilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_register_normalizes_email_and_rejects_mixed_case_duplicate(): void
    {
        $this->postJson('/api/register', [
            'name' => 'Salma',
            'email' => '  Salma@Derb.local ',
            'password' => 'Secret1234',
            'password_confirmation' => 'Secret1234',
            'consent' => true,
        ])->assertStatus(201);

        $this->postJson('/api/register', [
            'name' => 'Salma Duplicate',
            'email' => 'salma@derb.local',
            'password' => 'Secret1234',
            'password_confirmation' => 'Secret1234',
            'consent' => true,
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email']);
    }

    public function test_account_deletion_anonymizes_active_and_trashed_reports(): void
    {
        $user = User::factory()->create();

        $active = Report::create([
            'user_id' => $user->id,
            'category' => 'broken_sidewalk',
            'severity' => 'high',
            'latitude' => 33.5883,
            'longitude' => -7.6322,
            'status' => 'active',
            'expires_at' => now()->addDays(30),
        ]);

        $trashed = Report::create([
            'user_id' => $user->id,
            'category' => 'parked_car',
            'severity' => 'low',
            'latitude' => 33.5890,
            'longitude' => -7.6200,
            'status' => 'active',
            'expires_at' => now()->addDays(14),
        ]);
        $trashed->delete();

        Sanctum::actingAs($user);
        $this->deleteJson('/api/account')->assertStatus(200);

        $this->assertDatabaseMissing('users', ['id' => $user->id]);
        $this->assertDatabaseHas('reports', ['id' => $active->id, 'user_id' => null]);
        $this->assertDatabaseHas('reports', ['id' => $trashed->id, 'user_id' => null]);
    }

    public function test_api_returns_json_401_without_accept_header(): void
    {
        $response = $this->get('/api/me');
        $response->assertStatus(401);
        $this->assertStringContainsString('application/json', (string) $response->headers->get('content-type'));
    }

    public function test_admin_endpoints_allow_burst_above_30_requests_per_minute(): void
    {
        $admin = User::factory()->create();
        $admin->is_admin = true;
        $admin->save();

        Sanctum::actingAs($admin);

        for ($i = 0; $i < 35; $i++) {
            $this->getJson('/api/admin/stats')->assertStatus(200);
        }
    }
}
