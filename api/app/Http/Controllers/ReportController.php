<?php

namespace App\Http\Controllers;

use App\Models\Report;
use App\Models\Vote;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ReportController extends Controller
{
    public function index()
    {
        $reports = Report::active()
            ->withCount([
                'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
                'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
            ])
            ->with(['user:id,name'])
            ->latest()
            ->paginate(50);

        return response()->json($reports);
    }

    public function near(Request $request)
    {
        $validated = $request->validate([
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
            'radius' => ['nullable', 'numeric', 'min:0.1', 'max:50'],
        ]);

        $radius = (float) ($validated['radius'] ?? 5);

        $reports = Report::active()
            ->near((float) $validated['lat'], (float) $validated['lng'], $radius)
            ->withCount([
                'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
                'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
            ])
            ->with(['user:id,name'])
            ->latest()
            ->paginate(50);

        return response()->json($reports);
    }

    public function show(Report $report)
    {
        $report->load(['user:id,name']);
        $report->loadCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
        ]);

        return response()->json($report);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'category' => ['required', 'string', Rule::in(Report::CATEGORIES)],
            'severity' => ['required', 'string', Rule::in(Report::SEVERITIES)],
            'note' => ['nullable', 'string', 'max:500'],
            'location' => ['required', 'array'],
            'location.lat' => ['required', 'numeric', 'between:-90,90'],
            'location.lng' => ['required', 'numeric', 'between:-180,180'],
        ]);

        $lat = (float) $validated['location']['lat'];
        $lng = (float) $validated['location']['lng'];

        // Default expiry: 14 days for temporary hazards, 30 days for structural ones.
        $temporary = in_array($validated['category'], ['parked_car', 'blocked_sidewalk', 'construction'], true);
        $expiresAt = $temporary ? now()->addDays(14) : now()->addDays(30);

        $report = $request->user()->reports()->create([
            'category' => $validated['category'],
            'severity' => $validated['severity'],
            'note' => $validated['note'] ?? null,
            'latitude' => $lat,
            'longitude' => $lng,
            'status' => 'active',
            'expires_at' => $expiresAt,
        ]);

        if (DB::getDriverName() === 'pgsql') {
            DB::statement(
                'UPDATE reports SET location = ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography WHERE id = ?',
                [$lng, $lat, $report->id]
            );
        }

        $report->loadCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
        ]);

        return response()->json($report, 201);
    }

    public function vote(Request $request, Report $report)
    {
        $userId = (int) $request->user()->id;

        if ($report->belongsToUser($userId)) {
            return response()->json([
                'error' => 'Vous ne pouvez pas voter sur votre propre signalement.',
            ], 403);
        }

        $validated = $request->validate([
            'vote' => ['required', 'string', Rule::in(['confirm', 'dispute'])],
        ]);

        $existing = Vote::where('user_id', $userId)
            ->where('report_id', $report->id)
            ->first();

        if ($existing) {
            if ($existing->vote === $validated['vote']) {
                $existing->delete();
                $message = 'Vote retiré.';
            } else {
                $existing->update(['vote' => $validated['vote']]);
                $message = 'Vote mis à jour.';
            }
        } else {
            Vote::create([
                'user_id' => $userId,
                'report_id' => $report->id,
                'vote' => $validated['vote'],
            ]);
            $message = 'Vote enregistré.';
        }

        return response()->json([
            'message' => $message,
            'confirms_count' => $report->confirmsCount(),
            'disputes_count' => $report->disputesCount(),
        ]);
    }
}
