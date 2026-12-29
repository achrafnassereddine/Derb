<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\RoutingController;
use Illuminate\Support\Facades\Route;

// Public authentication endpoints (rate-limited)
Route::middleware('throttle:10,1')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
});

// Public read-only report endpoints (keep /near BEFORE /{report})
Route::middleware('throttle:60,1')->group(function () {
    Route::get('/reports/near', [ReportController::class, 'near']);
    Route::get('/reports', [ReportController::class, 'index']);
    Route::get('/reports/{report}', [ReportController::class, 'show']);

    Route::get('/score', [RoutingController::class, 'score']);
    Route::get('/demo-graph', [RoutingController::class, 'graph']);
    Route::get('/routes', [RoutingController::class, 'routes']);
});

// Protected Sanctum endpoints (citizen app)
Route::middleware(['auth:sanctum', 'throttle:30,1'])->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::delete('/account', [AuthController::class, 'destroy']);

    Route::post('/reports', [ReportController::class, 'store']);
    Route::post('/reports/{report}/vote', [ReportController::class, 'vote']);
});

// Admin moderation endpoints (higher rate limit for filtering, map & bulk actions; authorized via is_admin)
Route::middleware(['auth:sanctum', 'throttle:120,1'])->prefix('admin')->group(function () {
    Route::get('/stats', [AdminController::class, 'stats']);
    Route::get('/map', [AdminController::class, 'mapData']);
    Route::get('/reports/export', [AdminController::class, 'exportCsv']);
    Route::post('/reports/bulk', [AdminController::class, 'bulkModerate']);
    Route::get('/reports', [AdminController::class, 'reports']);
    Route::get('/reports/{reportId}', [AdminController::class, 'showReport'])->whereNumber('reportId');
    Route::patch('/reports/{report}', [AdminController::class, 'moderate']);
    Route::delete('/reports/{report}', [AdminController::class, 'destroyReport']);
    Route::post('/reports/{reportId}/restore', [AdminController::class, 'restoreReport'])->whereNumber('reportId');
});
