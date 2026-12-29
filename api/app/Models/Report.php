<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

class Report extends Model
{
    use HasFactory, SoftDeletes;

    public const CATEGORIES = [
        'broken_sidewalk',
        'blocked_sidewalk',
        'parked_car',
        'construction',
        'no_ramp',
        'poor_lighting',
        'unsafe_crossing',
    ];

    public const SEVERITIES = ['low', 'medium', 'high'];

    protected $fillable = [
        'user_id',
        'category',
        'severity',
        'note',
        'latitude',
        'longitude',
        'status',
        'expires_at',
    ];

    protected static function booted(): void
    {
        static::saved(function (Report $report): void {
            if (DB::getDriverName() !== 'pgsql') {
                return;
            }

            if ($report->wasRecentlyCreated || $report->wasChanged(['latitude', 'longitude'])) {
                DB::statement(
                    'UPDATE reports SET location = ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography WHERE id = ?',
                    [$report->longitude, $report->latitude, $report->id]
                );
            }
        });
    }

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'expires_at' => 'datetime',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function votes()
    {
        return $this->hasMany(Vote::class);
    }

    public function moderationLogs()
    {
        return $this->hasMany(ModerationLog::class)->latest();
    }

    public function confirmsCount(): int
    {
        return $this->votes()->where('vote', 'confirm')->count();
    }

    public function disputesCount(): int
    {
        return $this->votes()->where('vote', 'dispute')->count();
    }

    public function belongsToUser(int $userId): bool
    {
        return $this->user_id !== null && (int) $this->user_id === $userId;
    }

    public function scopeActive($query)
    {
        return $query
            ->where('status', 'active')
            ->where(function ($q) {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
            });
    }

    public function scopeExpired($query)
    {
        return $query
            ->where('status', 'active')
            ->whereNotNull('expires_at')
            ->where('expires_at', '<=', now());
    }

    public function scopeNear($query, float $lat, float $lng, float $radiusKm = 5.0)
    {
        if (DB::getDriverName() === 'pgsql') {
            $meters = $radiusKm * 1000;

            return $query->whereRaw(
                'ST_DWithin(location, ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography, ?)',
                [$lng, $lat, $meters]
            );
        }

        $latDelta = $radiusKm / 111.32;
        $lngDelta = $radiusKm / (111.32 * max(cos(deg2rad($lat)), 0.01));

        return $query
            ->whereBetween('latitude', [$lat - $latDelta, $lat + $latDelta])
            ->whereBetween('longitude', [$lng - $lngDelta, $lng + $lngDelta]);
    }
}