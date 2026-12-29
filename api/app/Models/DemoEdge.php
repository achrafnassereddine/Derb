<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DemoEdge extends Model
{
    protected $fillable = [
        'from_node_id',
        'to_node_id',
        'distance_m',
        'is_lit',
        'waypoints',
    ];

    protected function casts(): array
    {
        return [
            'distance_m' => 'integer',
            'is_lit' => 'boolean',
            'waypoints' => 'array',
        ];
    }

    public function fromNode()
    {
        return $this->belongsTo(DemoNode::class, 'from_node_id');
    }

    public function toNode()
    {
        return $this->belongsTo(DemoNode::class, 'to_node_id');
    }
}