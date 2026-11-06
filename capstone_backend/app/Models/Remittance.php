<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Remittance extends Model
{
    protected $guarded = [];

    protected $casts = ['received_at' => 'datetime'];

    public function shift()    { return $this->belongsTo(Shift::class); }
    public function staff()    { return $this->belongsTo(User::class, 'staff_id'); }
    public function receiver() { return $this->belongsTo(User::class, 'received_by'); }
}