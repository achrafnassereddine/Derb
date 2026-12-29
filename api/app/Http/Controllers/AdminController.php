<?php

namespace App\Http\Controllers;

use App\Models\DemoEdge;
use App\Models\DemoNode;
use App\Models\ModerationLog;
use App\Models\Report;
use App\Models\User;
use App\Models\Vote;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdminController extends Controller
{
    private function ensureAdmin(Request $request): void
    {
        if (! $request->user()?->is_admin) {
            abort(403, 'Accès réservé aux administrateurs.');
        }
    }

    private function applyReportFilters(Builder $query, Request $request): Builder
    {
        $status = (string) $request->query('status', '');
        if ($status === 'trashed') {
            $query->onlyTrashed();
        } elseif ($status === 'active') {
            $query->active();
        } elseif ($status === 'expired') {
            $query->expired();
        } elseif (in_array($status, ['resolved', 'dismissed'], true)) {
            $query->where('status', $status);
        }

        $category = (string) $request->query('category', '');
        if (in_array($category, Report::CATEGORIES, true)) {
            $query->where('category', $category);
        }

        $severity = (string) $request->query('severity', '');
        if (in_array($severity, Report::SEVERITIES, true)) {
            $query->where('severity', $severity);
        }

        if (filter_var($request->query('disputed'), FILTER_VALIDATE_BOOLEAN)) {
            $query->whereHas('votes', fn ($q) => $q->where('vote', 'dispute'));
        }

        $search = trim((string) $request->query('q', ''));
        if ($search !== '') {
            $escaped = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower($search));
            $like = '%'.$escaped.'%';

            $query->where(function ($sub) use ($search, $like) {
                $sub->whereRaw("LOWER(COALESCE(note, '')) LIKE ? ESCAPE '!'", [$like])
                    ->orWhereRaw("LOWER(category) LIKE ? ESCAPE '!'", [$like])
                    ->orWhereHas('user', fn ($u) => $u->whereRaw("LOWER(name) LIKE ? ESCAPE '!'", [$like]));
                if (ctype_digit($search)) {
                    $sub->orWhere('id', (int) $search);
                }
            });
        }

        return $query;
    }

    private function applySort(Builder $query, string $sort): Builder
    {
        switch ($sort) {
            case 'oldest':
                return $query->oldest();
            case 'severity':
                return $query
                    ->orderByRaw("CASE severity WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END DESC")
                    ->latest();
            case 'most_disputed':
                return $query->orderByDesc('disputes_count')->latest();
            case 'most_confirmed':
                return $query->orderByDesc('confirms_count')->latest();
            case 'expiring_soon':
                return $query
                    ->orderByRaw('CASE WHEN expires_at IS NULL THEN 1 ELSE 0 END ASC')
                    ->orderBy('expires_at', 'asc');
            case 'newest':
            default:
                return $query->latest();
        }
    }

    private function decorateReport(Report $report): Report
    {
        $report->setAttribute(
            'is_expired',
            $report->status === 'active'
                && $report->expires_at !== null
                && $report->expires_at->isPast()
        );

        return $report;
    }

    public function stats(Request $request)
    {
        $this->ensureAdmin($request);

        $activeCount = Report::active()->count();
        $expiredCount = Report::expired()->count();
        $resolvedCount = Report::where('status', 'resolved')->count();
        $dismissedCount = Report::where('status', 'dismissed')->count();
        $trashedCount = Report::onlyTrashed()->count();
        $highActiveCount = Report::active()->where('severity', 'high')->count();
        $disputedActiveCount = Report::active()
            ->whereHas('votes', fn ($q) => $q->where('vote', 'dispute'))
            ->count();

        $byCategory = Report::select('category', DB::raw('COUNT(*) as total'))
            ->groupBy('category')
            ->orderByDesc('total')
            ->get();

        $bySeverity = Report::select('severity', DB::raw('COUNT(*) as total'))
            ->groupBy('severity')
            ->get();

        $start = now()->subDays(13)->startOfDay();
        $recentDates = Report::withTrashed()
            ->where('created_at', '>=', $start)
            ->pluck('created_at');

        $countsByDate = [];
        for ($i = 13; $i >= 0; $i--) {
            $countsByDate[now()->subDays($i)->format('Y-m-d')] = 0;
        }
        foreach ($recentDates as $dt) {
            if (! $dt) {
                continue;
            }
            $key = $dt->format('Y-m-d');
            if (array_key_exists($key, $countsByDate)) {
                $countsByDate[$key]++;
            }
        }
        $trend14d = [];
        foreach ($countsByDate as $date => $count) {
            $trend14d[] = ['date' => $date, 'count' => $count];
        }

        $recentActivity = ModerationLog::with([
            'admin:id,name',
            'report:id,category,status,deleted_at',
        ])
            ->latest()
            ->limit(8)
            ->get();

        return response()->json([
            'totals' => [
                'reports' => Report::count(),
                'active_reports' => $activeCount,
                'expired_reports' => $expiredCount,
                'resolved_reports' => $resolvedCount,
                'dismissed_reports' => $dismissedCount,
                'trashed_reports' => $trashedCount,
                'high_severity_active' => $highActiveCount,
                'disputed_active' => $disputedActiveCount,
                'users' => User::count(),
                'votes' => Vote::count(),
            ],
            'by_status' => [
                ['status' => 'active', 'total' => $activeCount],
                ['status' => 'expired', 'total' => $expiredCount],
                ['status' => 'resolved', 'total' => $resolvedCount],
                ['status' => 'dismissed', 'total' => $dismissedCount],
            ],
            'by_category' => $byCategory,
            'by_severity' => $bySeverity,
            'trend_14d' => $trend14d,
            'recent_activity' => $recentActivity,
        ]);
    }

    public function reports(Request $request)
    {
        $this->ensureAdmin($request);

        $perPage = max(10, min(100, (int) $request->query('per_page', 25)));
        $sort = (string) $request->query('sort', 'newest');

        $query = Report::withCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
            'moderationLogs as moderation_logs_count',
        ])->with(['user:id,name']);

        $this->applyReportFilters($query, $request);
        $this->applySort($query, $sort);

        $paginator = $query->paginate($perPage);
        $paginator->getCollection()->each(fn (Report $report) => $this->decorateReport($report));

        return response()->json($paginator);
    }

    public function showReport(Request $request, int $reportId)
    {
        $this->ensureAdmin($request);

        $report = Report::withTrashed()
            ->with([
                'user:id,name,email',
                'moderationLogs.admin:id,name',
            ])
            ->withCount([
                'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
                'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
            ])
            ->findOrFail($reportId);

        $this->decorateReport($report);

        return response()->json($report);
    }

    public function moderate(Request $request, Report $report)
    {
        $this->ensureAdmin($request);

        $validated = $request->validate([
            'status' => ['nullable', 'string', Rule::in(['active', 'resolved', 'dismissed'])],
            'severity' => ['nullable', 'string', Rule::in(Report::SEVERITIES)],
            'extend_days' => ['nullable', 'integer', 'min:1', 'max:90'],
            'moderation_note' => ['nullable', 'string', 'max:500'],
        ]);

        $note = isset($validated['moderation_note']) ? trim($validated['moderation_note']) : null;
        if ($note === '') {
            $note = null;
        }
        $adminId = (int) $request->user()->id;

        DB::transaction(function () use ($report, $validated, $note, $adminId) {
            if (isset($validated['status']) && $validated['status'] !== $report->status) {
                $from = $report->status;
                $to = $validated['status'];
                $report->status = $to;

                ModerationLog::create([
                    'report_id' => $report->id,
                    'admin_id' => $adminId,
                    'action' => 'status_changed',
                    'from_value' => $from,
                    'to_value' => $to,
                    'note' => $note,
                ]);
            }

            if (isset($validated['severity']) && $validated['severity'] !== $report->severity) {
                $from = $report->severity;
                $to = $validated['severity'];
                $report->severity = $to;

                ModerationLog::create([
                    'report_id' => $report->id,
                    'admin_id' => $adminId,
                    'action' => 'severity_changed',
                    'from_value' => $from,
                    'to_value' => $to,
                    'note' => $note,
                ]);
            }

            if (isset($validated['extend_days'])) {
                $days = (int) $validated['extend_days'];
                $fromDate = $report->expires_at?->toDateString();
                $base = ($report->expires_at && $report->expires_at->isFuture())
                    ? $report->expires_at->copy()
                    : now();
                $report->expires_at = $base->addDays($days);

                ModerationLog::create([
                    'report_id' => $report->id,
                    'admin_id' => $adminId,
                    'action' => 'expiry_extended',
                    'from_value' => $fromDate,
                    'to_value' => $report->expires_at->toDateString(),
                    'note' => $note ?? "+{$days} jours",
                ]);
            }

            if ($report->isDirty()) {
                $report->save();
            }
        });

        $report->load(['user:id,name,email', 'moderationLogs.admin:id,name']);
        $report->loadCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
            'moderationLogs as moderation_logs_count',
        ]);
        $this->decorateReport($report);

        return response()->json($report);
    }

    public function bulkModerate(Request $request)
    {
        $this->ensureAdmin($request);

        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => ['integer'],
            'action' => ['required', 'string', Rule::in(['resolve', 'dismiss', 'reactivate', 'delete'])],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $ids = array_values(array_unique($validated['ids']));
        $action = $validated['action'];
        $note = isset($validated['note']) && trim($validated['note']) !== ''
            ? trim($validated['note'])
            : null;
        $adminId = (int) $request->user()->id;

        $statusMap = [
            'resolve' => 'resolved',
            'dismiss' => 'dismissed',
            'reactivate' => 'active',
        ];

        $updated = 0;
        $skipped = 0;

        DB::transaction(function () use ($ids, $action, $note, $adminId, $statusMap, &$updated, &$skipped) {
            $reports = Report::whereIn('id', $ids)->get();
            $skipped += max(0, count($ids) - $reports->count());

            foreach ($reports as $report) {
                if ($action === 'delete') {
                    $report->delete();
                    ModerationLog::create([
                        'report_id' => $report->id,
                        'admin_id' => $adminId,
                        'action' => 'trashed',
                        'from_value' => $report->status,
                        'to_value' => 'trashed',
                        'note' => $note,
                    ]);
                    $updated++;

                    continue;
                }

                $target = $statusMap[$action];
                if ($report->status === $target) {
                    $skipped++;

                    continue;
                }

                $from = $report->status;
                $report->update(['status' => $target]);
                ModerationLog::create([
                    'report_id' => $report->id,
                    'admin_id' => $adminId,
                    'action' => 'status_changed',
                    'from_value' => $from,
                    'to_value' => $target,
                    'note' => $note,
                ]);
                $updated++;
            }
        });

        return response()->json([
            'updated' => $updated,
            'skipped' => $skipped,
        ]);
    }

    public function destroyReport(Request $request, Report $report)
    {
        $this->ensureAdmin($request);

        $note = trim((string) $request->input('note', ''));
        $adminId = (int) $request->user()->id;

        DB::transaction(function () use ($report, $note, $adminId) {
            $from = $report->status;
            $report->delete();

            ModerationLog::create([
                'report_id' => $report->id,
                'admin_id' => $adminId,
                'action' => 'trashed',
                'from_value' => $from,
                'to_value' => 'trashed',
                'note' => $note !== '' ? $note : null,
            ]);
        });

        return response()->json(['message' => 'Signalement déplacé dans la corbeille.']);
    }

    public function restoreReport(Request $request, int $reportId)
    {
        $this->ensureAdmin($request);

        $report = Report::onlyTrashed()->findOrFail($reportId);
        $adminId = (int) $request->user()->id;

        DB::transaction(function () use ($report, $adminId) {
            $report->restore();

            ModerationLog::create([
                'report_id' => $report->id,
                'admin_id' => $adminId,
                'action' => 'restored',
                'from_value' => 'trashed',
                'to_value' => $report->status,
                'note' => null,
            ]);
        });

        $report->load(['user:id,name,email', 'moderationLogs.admin:id,name']);
        $report->loadCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
            'moderationLogs as moderation_logs_count',
        ]);
        $this->decorateReport($report);

        return response()->json($report);
    }

    public function mapData(Request $request)
    {
        $this->ensureAdmin($request);

        $query = Report::withCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
        ])->with(['user:id,name']);

        $this->applyReportFilters($query, $request);

        $reports = $query->latest()->limit(300)->get()->map(function (Report $report) {
            $this->decorateReport($report);

            return [
                'id' => $report->id,
                'category' => $report->category,
                'severity' => $report->severity,
                'status' => $report->status,
                'is_expired' => (bool) $report->getAttribute('is_expired'),
                'latitude' => $report->latitude,
                'longitude' => $report->longitude,
                'note' => $report->note,
                'confirms_count' => (int) $report->confirms_count,
                'disputes_count' => (int) $report->disputes_count,
                'user_name' => $report->user?->name ?? 'Anonyme',
                'created_at' => $report->created_at?->toIso8601String(),
                'expires_at' => $report->expires_at?->toIso8601String(),
            ];
        })->values();

        return response()->json([
            'nodes' => DemoNode::orderBy('id')->get(),
            'edges' => DemoEdge::orderBy('id')->get(),
            'reports' => $reports,
        ]);
    }

    public function exportCsv(Request $request)
    {
        $this->ensureAdmin($request);

        $sort = (string) $request->query('sort', 'newest');
        $query = Report::withCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
        ])->with(['user:id,name']);

        $this->applyReportFilters($query, $request);
        $this->applySort($query, $sort);

        $reports = $query->limit(2000)->get();
        $filename = 'derb-signalements-'.now()->format('Y-m-d').'.csv';

        $sanitize = static function (mixed $value): string {
            $str = (string) ($value ?? '');
            if ($str !== '' && ! is_numeric($str) && in_array($str[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
                return "'".$str;
            }

            return $str;
        };

        return response()->streamDownload(function () use ($reports, $sanitize) {
            $handle = fopen('php://output', 'w');
            // UTF-8 BOM for proper French accent display in Excel.
            fwrite($handle, "\xEF\xBB\xBF");

            fputcsv($handle, [
                'ID',
                'Categorie',
                'Gravite',
                'Statut',
                'Expire',
                'Note',
                'Latitude',
                'Longitude',
                'Auteur',
                'Confirmations',
                'Contestations',
                'Cree le',
                'Expire le',
            ], ',', '"', '\\');

            foreach ($reports as $report) {
                $isExpired = $report->status === 'active'
                    && $report->expires_at !== null
                    && $report->expires_at->isPast();

                fputcsv($handle, [
                    $report->id,
                    $sanitize($report->category),
                    $sanitize($report->severity),
                    $sanitize($report->status),
                    $isExpired ? 'oui' : 'non',
                    $sanitize($report->note),
                    $report->latitude,
                    $report->longitude,
                    $sanitize($report->user?->name ?? 'Anonyme'),
                    (int) $report->confirms_count,
                    (int) $report->disputes_count,
                    $report->created_at?->toDateTimeString() ?? '',
                    $report->expires_at?->toDateTimeString() ?? '',
                ], ',', '"', '\\');
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}