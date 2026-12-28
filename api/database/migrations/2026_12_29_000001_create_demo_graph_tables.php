<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('demo_nodes', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique();
            $table->string('name', 120);
            $table->string('district', 80);
            $table->double('latitude');
            $table->double('longitude');
            $table->timestamps();
        });

        Schema::create('demo_edges', function (Blueprint $table) {
            $table->id();
            $table->foreignId('from_node_id')->constrained('demo_nodes')->cascadeOnDelete();
            $table->foreignId('to_node_id')->constrained('demo_nodes')->cascadeOnDelete();
            $table->integer('distance_m');
            $table->boolean('is_lit')->default(true);
            $table->timestamps();

            $table->unique(['from_node_id', 'to_node_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('demo_edges');
        Schema::dropIfExists('demo_nodes');
    }
};
