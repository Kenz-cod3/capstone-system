<?php

namespace App\Http\Controllers;

use App\Events\NotificationCreated;
use App\Models\Notification;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class NotificationController extends Controller
{
    // GET ALL NOTIFICATIONS (ADMIN VIEW)
    public function index()
    {
        return response()->json(
            Notification::with('user')
                ->latest('created_at')
                ->get(),
            200
        );
    }

    //  CREATE NOTIFICATION
    public function store(Request $request)
    {
        $validated = $request->validate([
            'user_id' => 'required|exists:users,id',
            'title' => 'required|string|max:255',
            'message' => 'required|string',
        ]);

        $validated['is_read'] = false;

        $notification = Notification::create($validated);

        // REALTIME NOTIFICATION
        broadcast(new NotificationCreated($notification));

        return response()->json([
            'message' => 'Notification created',
            'data' => $notification
        ], 201);
    }

    // GET SINGLE NOTIFICATION
    public function show($id)
    {
        $notification = Notification::with('user')
            ->findOrFail($id);

        return response()->json($notification, 200);
    }

    // DELETE NOTIFICATION
    public function destroy($id)
    {
        $notification = Notification::findOrFail($id);

        $notification->delete();

        return response()->json([
            'message' => 'Notification deleted'
        ], 200);
    }

    // MARK ALL AS READ
    public function markAllAsRead($id)
    {
        Notification::where('user_id', $id)
            ->where('is_read', false)
            ->update([
                'is_read' => true
            ]);

        return response()->json([
            'message' => 'All notifications marked as read'
        ]);
    }

    // MARK SINGLE AS READ
    public function markAsRead($id)
    {
        Log::info("MARK AS READ CALLED", [
            'notification_id' => $id,
            'time' => now(),
        ]);

        $notification = Notification::findOrFail($id);

        $notification->update([
            'is_read' => true
        ]);

        return response()->json([
            'message' => 'Marked as read'
        ]);
    }

    // MARK SINGLE AS UNREAD
    public function markAsUnread($id)
    {
        $notification = Notification::findOrFail($id);

        $notification->update([
            'is_read' => false
        ]);

        return response()->json([
            'message' => 'Marked as unread'
        ], 200);
    }

    // UNREAD COUNT
    public function unreadCount($id)
    {
        return response()->json([
            'count' => Notification::where('user_id', $id)
                ->where('is_read', false)
                ->count()
        ]);
    }

    // GET NOTIFICATIONS OF CURRENT USER
    public function getByUser(Request $request, $id)
    {
        $limit = (int) $request->query('limit', 10);
        $offset = (int) $request->query('offset', 0);

        $notifications = Notification::select([
            'id',
            'title',
            'message',
            'booking_id',
            'room_incident_id',
            'is_read',
            'created_at',
        ])
            ->where('user_id', $id)
            ->latest('created_at')
            ->skip($offset)
            ->take($limit)
            ->get();

        return response()->json($notifications);
    }
    // public function getByUser(Request $request)
    // {
    //     $user = $request->user();

    //     $limit = $request->query('limit', 10);
    //     $offset = $request->query('offset', 0);

    //     return response()->json(
    //         Notification::where('user_id', $user->id)
    //             ->latest()
    //             ->skip($offset)
    //             ->take($limit)
    //             ->get(),
    //         200
    //     );
    // }

    // GET ALL CURRENT USER NOTIFICATIONS
    public function getCurrentUserNotifications(Request $request)
    {
        $user = $request->user();

        return response()->json(
            Notification::where('user_id', $user->id)
                ->latest()
                ->get(),
            200
        );
    }
}
