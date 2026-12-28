<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('category', 40);
            $table->string('severity', 20);
            $table->string('note', 500)->nullable();
            $table->double('latitude');
            $table->double('longitude');
            $table->string('status', 20)->default('active');
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['category', 'severity']);
            $table->index(['status', 'expires_at']);
            $table->index(['latitude', 'longitude']);
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('CREATE EXTENSION IF NOT EXISTS postgis');
            DB::statement('ALTER TABLE reports ADD COLUMN location geography(Point, 4326)');
            DB::statement('CREATE INDEX idx_reports_location ON reports USING GIST (location)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('reports');
    }
};
