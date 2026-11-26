<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CleaningLog extends Model
{
    protected $fillable = [
        'room_id',
        'booking_id',
        'housekeeper_id',
        'started_at',
        'completed_at',
    ];

    protected $casts = [
        'started_at'   => 'datetime',
        'completed_at' => 'datetime',
    ];

    public function room()
    {
        return $this->belongsTo(Room::class)->withTrashed();
    }

    public function booking()
    {
        return $this->belongsTo(Booking::class);
    }

    public function housekeeper()
    {
        return $this->belongsTo(User::class, 'housekeeper_id');
    }

    public function incidents()
    {
        return $this->hasMany(RoomIncident::class);
    }
}