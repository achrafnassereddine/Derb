<?php

namespace App\Services;

use App\Models\Report;
use Illuminate\Support\Collection;

class WalkabilityService
{
    private const BASE_SCORE = 80;

    private const SEVERITY_PENALTY = [
        'low' => 6,
        'medium' => 14,
        'high' => 24,
    ];

    public static function voteWeight(int $confirms, int $disputes): float
    {
        return ($confirms + $disputes) > 0
            ? 0.5 + (($confirms + 0.5) / ($confirms + $disputes + 1))
            : 1.0;
    }

    /**
     * Compute walkability score (0-100) and a separate confidence (0-100%)
     * for active reports near a coordinate. Missing data lowers confidence
     * and never counts as 100 / guaranteed good.
     */
    public function scoreArea(float $lat, float $lng, float $radiusKm = 1.0): array
    {
        $reports = Report::active()
            ->near($lat, $lng, $radiusKm)
            ->withCount([
                'votes as confirms_count' => fn ($q) => $q->where('vote', 'confirm'),
                'votes as disputes_count' => fn ($q) => $q->where('vote', 'dispute'),
            ])
            ->get();

        return $this->scoreReports($reports, $lat, $lng, $radiusKm);
    }

    /**
     * @param  Collection<int, Report>  $reports
     */
    public function scoreReports(Collection $reports, ?float $lat = null, ?float $lng = null, ?float $radiusKm = null): array
    {
        $count = $reports->count();
        $totalVotes = 0;
        $totalPenalty = 0.0;

        foreach ($reports as $report) {
            $confirms = (int) ($report->confirms_count ?? 0);
            $disputes = (int) ($report->disputes_count ?? 0);
            $totalVotes += $confirms + $disputes;

            $base = self::SEVERITY_PENALTY[$report->severity] ?? 10;
            $totalPenalty += $base * self::voteWeight($confirms, $disputes);
        }

        // Start from BASE_SCORE (80) so unobserved areas never claim 100/excellent
        // AND adding hazards always strictly lowers the score (no score inversion).
        $score = $count === 0
            ? self::BASE_SCORE
            : (int) max(0, min(self::BASE_SCORE, round(self::BASE_SCORE - $totalPenalty)));

        // Confidence starts low when data is missing and grows with observations + votes.
        $reportConfidence = min(60, $count * 12);
        $voteConfidence = min(35, $totalVotes * 7);
        $confidence = $count === 0
            ? 15
            : (int) min(95, max(25, $reportConfidence + $voteConfidence));

        $payload = [
            'score' => $score,
            'confidence' => $confidence,
            'reports_count' => $count,
            'votes_count' => $totalVotes,
            'has_sufficient_data' => $count >= 2,
            'disclaimer' => 'Estimation basée sur les données disponibles',
        ];

        if ($lat !== null && $lng !== null && $radiusKm !== null) {
            $payload['center'] = ['lat' => $lat, 'lng' => $lng];
            $payload['radius_km'] = $radiusKm;
        }

        return $payload;
    }
}