<?php

namespace App\Http\Controllers;

use App\Models\BookedRoom;
use App\Models\CleaningLog;
use Illuminate\Http\Request;

class CleaningLogController extends Controller
{
    private function housekeeperOnly(Request $request): void
    {
        if (!in_array($request->user()?->role, ['housekeeper', 'admin', 'staff'], true)) {
            abort(403, 'Forbidden');
        }
    }

    /**
     * Convert the stored photos array (paths) into absolute URLs.
     * Handles both "photos is JSON string" and "photos is array" cases.
     */
    private function photoUrls($incident): array
    {
        $photos = $incident->photos;

        if (is_string($photos)) {
            $photos = json_decode($photos, true) ?: [];
        }

        return collect($photos ?? [])
            ->filter()
            ->map(fn ($path) => asset('storage/' . ltrim($path, '/')))
            ->values()
            ->all();
    }

    /**
     * Housekeeper's own history (for the mobile History screen).
     */
    public function history(Request $request)
    {
        $this->housekeeperOnly($request);

        $logs = CleaningLog::with([
                'room.roomType',
                'incidents.resolvedBy:id,first_name,last_name,role',
            ])
            ->where('housekeeper_id', $request->user()->id)
            ->whereNotNull('completed_at')
            ->latest('completed_at')
            ->get()
            ->map(function ($log) {
                $incident = $log->incidents
                    ->sortByDesc('reported_at')
                    ->first();

                return [
                    'id'           => $log->id,
                    'room_number'  => $log->room?->room_number,
                    'room_type'    => $log->room?->roomType?->type_name,
                    'completed_at' => $log->completed_at,
                    'has_damage'   => $log->incidents->contains('report_type', 'damaged'),

                    'damage_summary' => $incident ? [
                        'report_type'      => $incident->report_type,
                        'note'             => $incident->note,
                        'status'           => $incident->status,
                        'resolved_at'      => $incident->resolved_at,
                        'resolved_by'      => $incident->resolvedBy
                            ? trim($incident->resolvedBy->first_name . ' ' . $incident->resolvedBy->last_name)
                            : null,
                        'resolved_by_role' => $incident->resolvedBy?->role,
                        'photo_urls'       => $this->photoUrls($incident),
                    ] : null,

                    // every report of this cleaning, in case there are several
                    'incidents' => $log->incidents->map(fn ($i) => [
                        'id'               => $i->id,
                        'report_type'      => $i->report_type,
                        'note'             => $i->note,
                        'status'           => $i->status,
                        'resolved_at'      => $i->resolved_at,
                        'resolved_by'      => $i->resolvedBy
                            ? trim($i->resolvedBy->first_name . ' ' . $i->resolvedBy->last_name)
                            : null,
                        'resolved_by_role' => $i->resolvedBy?->role,
                        'photo_urls'       => $this->photoUrls($i),
                    ])->values(),
                ];
            });

        return response()->json($logs);
    }

    /**
     * Admin / staff view: all cleanings, optional filters.
     * Params: housekeeper_id, room_id, per_page
     */
    public function index(Request $request)
    {
        if (!in_array($request->user()?->role, ['admin', 'staff'], true)) {
            abort(403, 'Forbidden');
        }

        $perPage = min(max((int) $request->query('per_page', 10), 1), 100);

        $logs = CleaningLog::with([
                'room.roomType',
                'housekeeper:id,first_name,last_name',
                'incidents.resolvedBy:id,first_name,last_name,role',
            ])
            ->when($request->housekeeper_id, fn ($q, $id) => $q->where('housekeeper_id', $id))
            ->when($request->room_id, fn ($q, $id) => $q->where('room_id', $id))
            ->latest('started_at')
            ->paginate($perPage);

        return response()->json($logs);
    }

    /**
     * Call this when a housekeeper starts cleaning (preparing -> ongoing).
     * Reuses the open log if it already exists, so a double tap won't duplicate.
     */
    public static function start(int $roomId, ?int $housekeeperId): CleaningLog
    {
        $open = CleaningLog::where('room_id', $roomId)
            ->whereNull('completed_at')
            ->latest('id')
            ->first();

        if ($open) {
            if (!$open->housekeeper_id && $housekeeperId) {
                $open->update(['housekeeper_id' => $housekeeperId]);
            }

            return $open;
        }

        // The stay that was just checked out in this room
        $lastStay = BookedRoom::where('room_id', $roomId)
            ->where('status', 'checked_out')
            ->whereNull('archived_at')
            ->whereNull('deleted_at')
            ->orderByDesc('check_out_time')
            ->orderByDesc('id')
            ->first();

        return CleaningLog::create([
            'room_id'        => $roomId,
            'booking_id'     => $lastStay?->booking_id,
            'housekeeper_id' => $housekeeperId,
            'started_at'     => now(),
        ]);
    }

    /**
     * Call this when cleaning is finished (ongoing -> available).
     */
    public static function finish(int $roomId): ?CleaningLog
    {
        $log = CleaningLog::where('room_id', $roomId)
            ->whereNull('completed_at')
            ->latest('id')
            ->first();

        $log?->update(['completed_at' => now()]);

        return $log;
    }
}