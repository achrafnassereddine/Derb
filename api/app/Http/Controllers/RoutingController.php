<?php

namespace App\Http\Controllers;

use App\Services\DemoRoutingService;
use App\Services\WalkabilityService;
use Illuminate\Http\Request;

class RoutingController extends Controller
{
    public function score(Request $request, WalkabilityService $walkability)
    {
        $validated = $request->validate([
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
            'radius' => ['nullable', 'numeric', 'min:0.1', 'max:20'],
        ]);

        return response()->json(
            $walkability->scoreArea(
                (float) $validated['lat'],
                (float) $validated['lng'],
                (float) ($validated['radius'] ?? 1.5)
            )
        );
    }

    public function graph(DemoRoutingService $routing)
    {
        return response()->json([
            'is_demo' => true,
            'demo_label' => 'Données de démonstration',
            'nodes' => $routing->getGraphNodes(),
        ]);
    }

    public function routes(Request $request, DemoRoutingService $routing)
    {
        $validated = $request->validate([
            'from' => ['required', 'integer', 'exists:demo_nodes,id'],
            'to' => ['required', 'integer', 'exists:demo_nodes,id', 'different:from'],
        ], [
            'from.required' => 'Veuillez sélectionner un point de départ.',
            'from.exists' => 'Le point de départ sélectionné est introuvable.',
            'to.required' => 'Veuillez sélectionner un point d\'arrivée.',
            'to.exists' => 'Le point d\'arrivée sélectionné est introuvable.',
            'to.different' => 'Le point de départ et le point d\'arrivée doivent être différents.',
        ]);

        $result = $routing->computeRoutes((int) $validated['from'], (int) $validated['to']);
        if (! $result) {
            return response()->json([
                'error' => 'Aucun itinéraire disponible entre ces deux points.',
            ], 404);
        }

        return response()->json($result);
    }
}