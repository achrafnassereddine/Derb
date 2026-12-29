<?php

namespace App\Http\Controllers;

use App\Models\Report;
use App\Models\Vote;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ReportController extends Controller
{
    private function attachUserVotes(LengthAwarePaginator $paginator, ?int $userId): LengthAwarePaginator
    {
        $collection = $paginator->getCollection();

        if (! $userId || $collection->isEmpty()) {
            $collection->each(fn (Report $report) => $report->setAttribute('user_vote', null));

            return $paginator;
        }

        $votesByReport = Vote::where('user_id', $userId)
            ->whereIn('report_id', $collection->pluck('id'))
            ->pluck('vote', 'report_id');

        $collection->each(function (Report $report) use ($votesByReport) {
            $report->setAttribute('user_vote', $votesByReport->get($report->id));
        });

        return $paginator;
    }

    public function index(Request $request)
    {
        $reports = Report::active()
            ->withCount([
                'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
                'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
            ])
            ->with(['user:id,name'])
            ->latest()
            ->paginate(50);

        $this->attachUserVotes($reports, $request->user('sanctum')?->id);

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

        $this->attachUserVotes($reports, $request->user('sanctum')?->id);

        return response()->json($reports);
    }

    public function show(Request $request, Report $report)
    {
        $report->load(['user:id,name']);
        $report->loadCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
        ]);

        $userId = $request->user('sanctum')?->id;
        $userVote = $userId
            ? Vote::where('user_id', $userId)->where('report_id', $report->id)->value('vote')
            : null;
        $report->setAttribute('user_vote', $userVote);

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
        $note = isset($validated['note']) ? trim($validated['note']) : null;
        if ($note === '') {
            $note = null;
        }

        // Default expiry: 14 days for temporary hazards, 30 days for structural ones.
        $temporary = in_array($validated['category'], ['parked_car', 'blocked_sidewalk', 'construction'], true);
        $expiresAt = $temporary ? now()->addDays(14) : now()->addDays(30);

        $report = $request->user()->reports()->create([
            'category' => $validated['category'],
            'severity' => $validated['severity'],
            'note' => $note,
            'latitude' => $lat,
            'longitude' => $lng,
            'status' => 'active',
            'expires_at' => $expiresAt,
        ]);

        $report->loadCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
        ]);
        $report->setAttribute('user_vote', null);

        return response()->json($report, 201);
    }

    public function vote(Request $request, Report $report)
    {
        $userId = (int) $request->user()->id;

        if ($report->status !== 'active' || ($report->expires_at && $report->expires_at->isPast())) {
            return response()->json([
                'error' => 'Impossible de voter sur un signalement inactif ou expiré.',
            ], 422);
        }

        if ($report->belongsToUser($userId)) {
            return response()->json([
                'error' => 'Vous ne pouvez pas voter sur votre propre signalement.',
            ], 403);
        }

        $validated = $request->validate([
            'vote' => ['required', 'string', Rule::in(['confirm', 'dispute'])],
        ]);

        try {
            $result = DB::transaction(function () use ($userId, $report, $validated): array {
                $existing = Vote::where('user_id', $userId)
                    ->where('report_id', $report->id)
                    ->lockForUpdate()
                    ->first();

                $currentVote = $validated['vote'];

                if ($existing) {
                    if ($existing->vote === $validated['vote']) {
                        $existing->delete();
                        $currentVote = null;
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

                return [
                    'message' => $message,
                    'user_vote' => $currentVote,
                    'confirms_count' => $report->confirmsCount(),
                    'disputes_count' => $report->disputesCount(),
                ];
            });
        } catch (UniqueConstraintViolationException) {
            return response()->json([
                'error' => 'Vote déjà en cours de traitement. Réessayez.',
            ], 409);
        }

        return response()->json($result);
    }
}
