<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DemoNode extends Model
{
    protected $fillable = [
        'code',
        'name',
        'district',
        'latitude',
        'longitude',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
        ];
    }
}
