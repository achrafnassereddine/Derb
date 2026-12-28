<?php

namespace App\Http\Controllers;

use App\Models\Report;
use App\Models\User;
use App\Models\Vote;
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

    public function stats(Request $request)
    {
        $this->ensureAdmin($request);

        $byCategory = Report::select('category', DB::raw('COUNT(*) as total'))
            ->groupBy('category')
            ->orderByDesc('total')
            ->get();

        $bySeverity = Report::select('severity', DB::raw('COUNT(*) as total'))
            ->groupBy('severity')
            ->get();

        return response()->json([
            'totals' => [
                'reports' => Report::count(),
                'active_reports' => Report::active()->count(),
                'resolved_reports' => Report::where('status', 'resolved')->count(),
                'dismissed_reports' => Report::where('status', 'dismissed')->count(),
                'users' => User::count(),
                'votes' => Vote::count(),
            ],
            'by_category' => $byCategory,
            'by_severity' => $bySeverity,
        ]);
    }

    public function reports(Request $request)
    {
        $this->ensureAdmin($request);

        $query = Report::withCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
        ])->with(['user:id,name']);

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        return response()->json($query->latest()->paginate(50));
    }

    public function moderate(Request $request, Report $report)
    {
        $this->ensureAdmin($request);

        $validated = $request->validate([
            'status' => ['required', 'string', Rule::in(['active', 'resolved', 'dismissed'])],
        ]);

        $report->update(['status' => $validated['status']]);
        $report->load(['user:id,name']);
        $report->loadCount([
            'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
            'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
        ]);

        return response()->json($report);
    }
}
