<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ModerationLog extends Model
{
    protected $fillable = [
        'report_id',
        'admin_id',
        'action',
        'from_value',
        'to_value',
        'note',
    ];

    public function report()
    {
        return $this->belongsTo(Report::class)->withTrashed();
    }

    public function admin()
    {
        return $this->belongsTo(User::class, 'admin_id');
    }
}