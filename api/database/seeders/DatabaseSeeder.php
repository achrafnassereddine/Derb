<?php

namespace Database\Seeders;

use App\Models\DemoEdge;
use App\Models\DemoNode;
use App\Models\Report;
use App\Models\User;
use App\Models\Vote;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $demoUser = User::firstOrCreate(
            ['email' => 'demo@derb.local'],
            ['name' => 'Compte Démo DERB', 'password' => env('DEMO_PASSWORD') ?: \Illuminate\Support\Str::random(16)]
        );

        $reviewer = User::firstOrCreate(
            ['email' => 'reviewer@derb.local'],
            ['name' => 'Observateur Casablanca', 'password' => env('REVIEW_PASSWORD') ?: \Illuminate\Support\Str::random(16)]
        );

        $admin = User::firstOrCreate(
            ['email' => 'admin@derb.local'],
            ['name' => 'Modérateur DERB', 'password' => env('ADMIN_PASSWORD') ?: \Illuminate\Support\Str::random(16)]
        );
        if (! $admin->is_admin) {
            $admin->is_admin = true;
            $admin->save();
        }

        $seedReports = [
            [
                'category' => 'broken_sidewalk',
                'severity' => 'high',
                'note' => 'Données de démonstration : dalles cassées sur le trottoir près du boulevard d’Anfa.',
                'latitude' => 33.5883,
                'longitude' => -7.6322,
                'confirms' => 1,
            ],
            [
                'category' => 'parked_car',
                'severity' => 'medium',
                'note' => 'Données de démonstration : véhicule stationné sur le trottoir face au passage piéton.',
                'latitude' => 33.5896,
                'longitude' => -7.6194,
                'confirms' => 1,
            ],
            [
                'category' => 'construction',
                'severity' => 'high',
                'note' => 'Données de démonstration : chantier sans couloir piéton protégé.',
                'latitude' => 33.5924,
                'longitude' => -7.6161,
                'confirms' => 0,
            ],
            [
                'category' => 'no_ramp',
                'severity' => 'medium',
                'note' => 'Données de démonstration : bordure haute sans rampe d’accès au carrefour.',
                'latitude' => 33.5815,
                'longitude' => -7.6260,
                'confirms' => 1,
            ],
            [
                'category' => 'poor_lighting',
                'severity' => 'medium',
                'note' => 'Données de démonstration : lampadaire hors service sur ce tronçon.',
                'latitude' => 33.5742,
                'longitude' => -7.5895,
                'confirms' => 0,
            ],
            [
                'category' => 'unsafe_crossing',
                'severity' => 'high',
                'note' => 'Données de démonstration : marquage effacé à une intersection très fréquentée.',
                'latitude' => 33.5790,
                'longitude' => -7.6115,
                'confirms' => 1,
            ],
            [
                'category' => 'blocked_sidewalk',
                'severity' => 'low',
                'note' => 'Données de démonstration : encombrement temporaire réduisant le passage.',
                'latitude' => 33.5685,
                'longitude' => -7.6030,
                'confirms' => 0,
            ],
        ];

        foreach ($seedReports as $item) {
            $report = Report::firstOrCreate(
                [
                    'latitude' => $item['latitude'],
                    'longitude' => $item['longitude'],
                    'category' => $item['category'],
                ],
                [
                    'user_id' => $demoUser->id,
                    'severity' => $item['severity'],
                    'note' => $item['note'],
                    'status' => 'active',
                    'expires_at' => now()->addDays(30),
                ]
            );

            if ($item['confirms'] > 0) {
                Vote::firstOrCreate(
                    [
                        'user_id' => $reviewer->id,
                        'report_id' => $report->id,
                    ],
                    ['vote' => 'confirm']
                );
            }
        }

        // Seed Casablanca pedestrian demo graph (Données de démonstration)
        $nodesData = [
            ['code' => 'nations_unies', 'name' => 'Place des Nations Unies', 'district' => 'Centre-Ville', 'latitude' => 33.5950, 'longitude' => -7.6187],
            ['code' => 'mohammed_v', 'name' => 'Place Mohammed V', 'district' => 'Centre-Ville', 'latitude' => 33.5906, 'longitude' => -7.6193],
            ['code' => 'marche_central', 'name' => 'Marché Central', 'district' => 'Centre-Ville', 'latitude' => 33.5944, 'longitude' => -7.6115],
            ['code' => 'parc_ligue_arabe', 'name' => 'Parc de la Ligue Arabe', 'district' => 'Gauthier', 'latitude' => 33.5872, 'longitude' => -7.6248],
            ['code' => 'anfa_west', 'name' => 'Bd d’Anfa · Ouest', 'district' => 'Anfa', 'latitude' => 33.5883, 'longitude' => -7.6322],
            ['code' => 'zerktouni_maarif', 'name' => 'Bd Zerktouni · Maârif', 'district' => 'Maârif', 'latitude' => 33.5812, 'longitude' => -7.6262],
            ['code' => 'twin_center', 'name' => 'Twin Center', 'district' => 'Maârif', 'latitude' => 33.5865, 'longitude' => -7.6328],
            ['code' => 'rond_point_mers_sultan', 'name' => 'Mers Sultan', 'district' => 'Mers Sultan', 'latitude' => 33.5789, 'longitude' => -7.6112],
            ['code' => 'habous', 'name' => 'Quartier Habous', 'district' => 'Habous', 'latitude' => 33.5740, 'longitude' => -7.5898],
            ['code' => 'gare_casa_port', 'name' => 'Casa-Port', 'district' => 'Centre-Ville', 'latitude' => 33.6003, 'longitude' => -7.6126],
        ];

        $nodeMap = [];
        foreach ($nodesData as $node) {
            $model = DemoNode::updateOrCreate(
                ['code' => $node['code']],
                $node
            );
            $nodeMap[$node['code']] = $model->id;
        }

        $edgesData = [
            ['gare_casa_port', 'nations_unies', 820, true],
            ['gare_casa_port', 'marche_central', 690, true],
            ['nations_unies', 'mohammed_v', 520, true],
            ['nations_unies', 'marche_central', 700, true],
            ['mohammed_v', 'parc_ligue_arabe', 650, true],
            ['mohammed_v', 'rond_point_mers_sultan', 1480, true],
            ['marche_central', 'rond_point_mers_sultan', 1750, true],
            ['parc_ligue_arabe', 'anfa_west', 710, true],
            ['parc_ligue_arabe', 'zerktouni_maarif', 690, true],
            ['anfa_west', 'twin_center', 240, true],
            ['twin_center', 'zerktouni_maarif', 840, true],
            ['zerktouni_maarif', 'rond_point_mers_sultan', 1410, true],
            ['rond_point_mers_sultan', 'habous', 2050, false],
            ['marche_central', 'habous', 2980, true],
            ['mohammed_v', 'marche_central', 840, true],
        ];

        foreach ($edgesData as [$fromCode, $toCode, $distance, $isLit]) {
            DemoEdge::updateOrCreate(
                [
                    'from_node_id' => $nodeMap[$fromCode],
                    'to_node_id' => $nodeMap[$toCode],
                ],
                [
                    'distance_m' => $distance,
                    'is_lit' => $isLit,
                ]
            );
        }
    }
}
