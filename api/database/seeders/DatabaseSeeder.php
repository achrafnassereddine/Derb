<?php

namespace Database\Seeders;

use App\Models\DemoEdge;
use App\Models\DemoNode;
use App\Models\Report;
use App\Models\User;
use App\Models\Vote;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->seedAdminUser();

        if (! app()->isProduction()) {
            $this->seedDemoReportsAndVotes();
        }

        if (! app()->isProduction() || config('derb.seed_demo_graph')) {
            $this->seedDemoGraph();
        }
    }

    private function seedAdminUser(): void
    {
        $adminEmail = strtolower(trim((string) config('derb.admin_email', 'admin@derb.local')));
        $adminPassword = config('derb.admin_password');

        $admin = User::where('email', $adminEmail)->first();

        if (! $admin) {
            if (app()->isProduction() && (empty($adminPassword) || strlen((string) $adminPassword) < 12)) {
                throw new RuntimeException(
                    'ADMIN_PASSWORD (at least 12 characters) must be set before seeding a new admin account in production.'
                );
            }

            $admin = User::create([
                'email' => $adminEmail,
                'name' => (string) config('derb.admin_name', 'Modérateur DERB'),
                'password' => $adminPassword ?: Str::random(16),
            ]);
        }

        if (! $admin->is_admin) {
            $admin->is_admin = true;
            $admin->save();
        }
    }

    private function seedDemoReportsAndVotes(): void
    {
        $demoUser = User::firstOrCreate(
            ['email' => 'demo@derb.local'],
            ['name' => 'Compte Démo DERB', 'password' => config('derb.demo_password') ?: Str::random(16)]
        );

        $reviewer = User::firstOrCreate(
            ['email' => 'reviewer@derb.local'],
            ['name' => 'Observateur Casablanca', 'password' => config('derb.review_password') ?: Str::random(16)]
        );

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
    }

    private function seedDemoGraph(): void
    {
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

        // Approximate street-corridor waypoints for demo visualization (Données de démonstration).
        $edgesData = [
            ['gare_casa_port', 'nations_unies', 820, true, [[33.5988, -7.6152], [33.5966, -7.6177]]],
            ['gare_casa_port', 'marche_central', 690, true, [[33.5984, -7.6118], [33.5962, -7.6116]]],
            ['nations_unies', 'mohammed_v', 520, true, [[33.5934, -7.6190], [33.5919, -7.6192]]],
            ['nations_unies', 'marche_central', 700, true, [[33.5949, -7.6162], [33.5947, -7.6138]]],
            ['mohammed_v', 'parc_ligue_arabe', 650, true, [[33.5902, -7.6223], [33.5886, -7.6240]]],
            ['mohammed_v', 'rond_point_mers_sultan', 1480, true, [[33.5882, -7.6184], [33.5854, -7.6164], [33.5823, -7.6138]]],
            ['marche_central', 'rond_point_mers_sultan', 1750, true, [[33.5912, -7.6104], [33.5871, -7.6098], [33.5828, -7.6104]]],
            ['parc_ligue_arabe', 'anfa_west', 710, true, [[33.5876, -7.6275], [33.5880, -7.6300]]],
            ['parc_ligue_arabe', 'zerktouni_maarif', 690, true, [[33.5852, -7.6253], [33.5831, -7.6258]]],
            ['anfa_west', 'twin_center', 240, true, [[33.5874, -7.6326]]],
            ['twin_center', 'zerktouni_maarif', 840, true, [[33.5847, -7.6309], [33.5829, -7.6285]]],
            ['zerktouni_maarif', 'rond_point_mers_sultan', 1410, true, [[33.5806, -7.6215], [33.5799, -7.6168], [33.5793, -7.6135]]],
            ['rond_point_mers_sultan', 'habous', 2050, false, [[33.5778, -7.6054], [33.5764, -7.5992], [33.5751, -7.5940]]],
            ['marche_central', 'habous', 2980, true, [[33.5924, -7.6058], [33.5886, -7.5998], [33.5832, -7.5948], [33.5782, -7.5914]]],
            ['mohammed_v', 'marche_central', 840, true, [[33.5916, -7.6177], [33.5925, -7.6156], [33.5936, -7.6136]]],
        ];

        foreach ($edgesData as [$fromCode, $toCode, $distance, $isLit, $waypoints]) {
            DemoEdge::updateOrCreate(
                [
                    'from_node_id' => $nodeMap[$fromCode],
                    'to_node_id' => $nodeMap[$toCode],
                ],
                [
                    'distance_m' => $distance,
                    'is_lit' => $isLit,
                    'waypoints' => $waypoints,
                ]
            );
        }
    }
}
