<?php

return [
    'admin_email' => env('ADMIN_EMAIL', 'admin@derb.local'),
    'admin_name' => env('ADMIN_NAME', 'Modérateur DERB'),
    'admin_password' => env('ADMIN_PASSWORD'),

    'demo_password' => env('DEMO_PASSWORD'),
    'review_password' => env('REVIEW_PASSWORD'),

    // Explicit opt-in for seeding the Casablanca corridor graph in production.
    'seed_demo_graph' => filter_var(env('SEED_DEMO_GRAPH', false), FILTER_VALIDATE_BOOL),
];
