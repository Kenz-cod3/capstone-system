<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class RoomIncident extends Model
{
    use HasFactory;

    protected $fillable = [
        'room_id',
        'cleaner_id',
        'resolved_by',
        'booking_id',
        'report_type',
        'status',
        'note',
        'damage_cost',
        'settled_at',
        'photos',
        'reported_at',
        'resolved_at',
    ];

    protected $casts = [
        'photos' => 'array',
        'damage_cost' => 'decimal:2',
        'reported_at' => 'datetime',
        'resolved_at' => 'datetime',
        'settled_at' => 'datetime',
    ];

    // Relationships
    public function room()
    {
        return $this->belongsTo(Room::class);
    }

    public function cleaner()
    {
        return $this->belongsTo(User::class, 'cleaner_id');
    }

    public function resolvedBy()
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

    public function booking()
    {
        return $this->belongsTo(Booking::class);
    }

    public function notifications()
    {
        return $this->hasMany(Notification::class, 'room_incident_id');
    }
}
