<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class RoomIncident extends Model
{
    use HasFactory;

    protected $fillable = [
        'cleaning_log_id',
        'room_id',
        'cleaner_id',
        'resolved_by',
        'booking_id',
        'charged_booking_id',
        'report_type',
        'status',
        'note',
        'damage_cost',
        'settled_at',
        'payment_intent_id',
        'payment_status',
        'settled_via',
        'qr_requested_by',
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

    public function cleaningLog()
    {
        return $this->belongsTo(CleaningLog::class);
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

    // Booking kung saan isinama ang damage fee na ito
    public function chargedBooking()
    {
        return $this->belongsTo(Booking::class, 'charged_booking_id');
    }

    public function notifications()
    {
        return $this->hasMany(Notification::class, 'room_incident_id');
    }

    // Damage fee payment (booking_payments.incident_id)
    public function payment()
    {
        return $this->hasOne(BookingPayment::class, 'incident_id')
            ->where('payment_status', 'paid');
    }
}
