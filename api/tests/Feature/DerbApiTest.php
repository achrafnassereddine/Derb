<?php

namespace Tests\Feature;

use App\Models\Report;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DerbApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_register_requires_consent(): void
    {
        $response = $this->postJson('/api/register', [
            'name' => 'Salma Benali',
            'email' => 'salma@example.ma',
            'password' => 'StrongPass123!',
            'password_confirmation' => 'StrongPass123!',
            'consent' => false,
        ]);

        $response->assertStatus(422)->assertJsonValidationErrors(['consent']);
    }

    public function test_user_can_register_login_and_fetch_profile(): void
    {
        $register = $this->postJson('/api/register', [
            'name' => 'Salma Benali',
            'email' => 'salma@example.ma',
            'password' => 'StrongPass123!',
            'password_confirmation' => 'StrongPass123!',
            'consent' => true,
        ]);

        $register->assertStatus(201)->assertJsonStructure(['user' => ['id', 'name', 'email'], 'token']);

        $login = $this->postJson('/api/login', [
            'email' => 'salma@example.ma',
            'password' => 'StrongPass123!',
        ]);

        $login->assertStatus(200)->assertJsonStructure(['user', 'token']);

        $this->withToken($login->json('token'))
            ->getJson('/api/me')
            ->assertStatus(200)
            ->assertJsonFragment(['email' => 'salma@example.ma']);
    }

    public function test_account_deletion_anonymizes_reports(): void
    {
        $user = User::factory()->create();
        $report = Report::create([
            'user_id' => $user->id,
            'category' => 'broken_sidewalk',
            'severity' => 'high',
            'note' => 'Trottoir cassé',
            'latitude' => 33.5731,
            'longitude' => -7.5898,
            'status' => 'active',
            'expires_at' => now()->addDays(30),
        ]);

        Sanctum::actingAs($user);

        $this->deleteJson('/api/account')->assertStatus(200);

        $this->assertDatabaseMissing('users', ['id' => $user->id]);
        $this->assertDatabaseHas('reports', ['id' => $report->id, 'user_id' => null]);
    }

    public function test_authenticated_user_can_create_report(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $response = $this->postJson('/api/reports', [
            'category' => 'no_ramp',
            'severity' => 'medium',
            'note' => 'Pas de rampe au carrefour',
            'location' => ['lat' => 33.58, 'lng' => -7.61],
        ]);

        $response->assertStatus(201)->assertJsonFragment([
            'category' => 'no_ramp',
            'severity' => 'medium',
        ]);
    }

    public function test_user_cannot_vote_on_own_report(): void
    {
        $user = User::factory()->create();
        $report = Report::create([
            'user_id' => $user->id,
            'category' => 'parked_car',
            'severity' => 'medium',
            'latitude' => 33.5731,
            'longitude' => -7.5898,
            'status' => 'active',
            'expires_at' => now()->addDays(14),
        ]);

        Sanctum::actingAs($user);

        $this->postJson("/api/reports/{$report->id}/vote", ['vote' => 'confirm'])
            ->assertStatus(403);
    }

    public function test_user_can_vote_switch_and_toggle_off_on_other_report(): void
    {
        $owner = User::factory()->create();
        $voter = User::factory()->create();
        $report = Report::create([
            'user_id' => $owner->id,
            'category' => 'construction',
            'severity' => 'high',
            'latitude' => 33.5731,
            'longitude' => -7.5898,
            'status' => 'active',
            'expires_at' => now()->addDays(14),
        ]);

        Sanctum::actingAs($voter);

        $this->postJson("/api/reports/{$report->id}/vote", ['vote' => 'confirm'])
            ->assertStatus(200)
            ->assertJsonFragment(['confirms_count' => 1, 'disputes_count' => 0, 'user_vote' => 'confirm']);

        $this->postJson("/api/reports/{$report->id}/vote", ['vote' => 'dispute'])
            ->assertStatus(200)
            ->assertJsonFragment(['confirms_count' => 0, 'disputes_count' => 1, 'user_vote' => 'dispute']);

        $this->postJson("/api/reports/{$report->id}/vote", ['vote' => 'dispute'])
            ->assertStatus(200)
            ->assertJsonFragment(['confirms_count' => 0, 'disputes_count' => 0, 'user_vote' => null]);
    }

    public function test_show_report_returns_authenticated_user_vote(): void
    {
        $owner = User::factory()->create();
        $voter = User::factory()->create();
        $report = Report::create([
            'user_id' => $owner->id,
            'category' => 'broken_sidewalk',
            'severity' => 'medium',
            'latitude' => 33.5731,
            'longitude' => -7.5898,
            'status' => 'active',
            'expires_at' => now()->addDays(14),
        ]);

        Sanctum::actingAs($voter);
        $this->postJson("/api/reports/{$report->id}/vote", ['vote' => 'confirm'])->assertStatus(200);

        $this->getJson("/api/reports/{$report->id}")
            ->assertStatus(200)
            ->assertJsonPath('user_vote', 'confirm');
    }

    public function test_cannot_vote_on_expired_or_inactive_report(): void
    {
        $owner = User::factory()->create();
        $voter = User::factory()->create();

        $expired = Report::create([
            'user_id' => $owner->id,
            'category' => 'parked_car',
            'severity' => 'low',
            'latitude' => 33.5731,
            'longitude' => -7.5898,
            'status' => 'active',
            'expires_at' => now()->subHour(),
        ]);

        $resolved = Report::create([
            'user_id' => $owner->id,
            'category' => 'construction',
            'severity' => 'high',
            'latitude' => 33.5732,
            'longitude' => -7.5899,
            'status' => 'resolved',
            'expires_at' => now()->addDays(10),
        ]);

        Sanctum::actingAs($voter);

        $this->postJson("/api/reports/{$expired->id}/vote", ['vote' => 'confirm'])->assertStatus(422);
        $this->postJson("/api/reports/{$resolved->id}/vote", ['vote' => 'confirm'])->assertStatus(422);
    }

    public function test_expired_reports_are_excluded_from_near_listing(): void
    {
        $user = User::factory()->create();
        $active = Report::create([
            'user_id' => $user->id,
            'category' => 'poor_lighting',
            'severity' => 'low',
            'latitude' => 33.5731,
            'longitude' => -7.5898,
            'status' => 'active',
            'expires_at' => now()->addDays(10),
        ]);
        $expired = Report::create([
            'user_id' => $user->id,
            'category' => 'parked_car',
            'severity' => 'low',
            'latitude' => 33.5732,
            'longitude' => -7.5899,
            'status' => 'active',
            'expires_at' => now()->subDay(),
        ]);

        $response = $this->getJson('/api/reports/near?lat=33.5731&lng=-7.5898&radius=5');
        $response->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($active->id, $ids);
        $this->assertNotContains($expired->id, $ids);
    }
}