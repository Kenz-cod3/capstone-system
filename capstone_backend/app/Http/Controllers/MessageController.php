<?php

namespace App\Http\Controllers;

use App\Models\Message;
use App\Models\MessageTarget;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use App\Events\MessageSent;
use App\Models\User;
use App\Models\Shift;

class MessageController extends Controller
{
    // Who can message whom (used by store() and chatUsers())
    private const CHAT_RULES = [
        'guest' => ['admin', 'staff'],
        'staff' => ['admin', 'staff', 'guest'],
        'admin' => ['admin', 'staff', 'guest', 'cashier'],
        'cashier' => ['admin'],
    ];

    public function index()
    {
        return response()->json(
            Message::with(['targets.user'])->get(),
            200
        );
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'sender_id' => 'required|exists:users,id',
            'content' => 'required|string',
            'targets' => 'required|array',
            'targets.*.target_id' => 'required|integer|exists:users,id',
        ]);

        $sender = \App\Models\User::findOrFail($validated['sender_id']);
        $allowed = self::CHAT_RULES[strtolower($sender->role)] ?? [];

        // VALIDATE ROLE RULES
        foreach ($validated['targets'] as $target) {

            $receiver = \App\Models\User::findOrFail(
                $target['target_id']
            );

            // prevent self messaging
            if ($sender->id === $receiver->id) {
                return response()->json([
                    'error' => 'You cannot message yourself'
                ], 400);
            }

            // role rules
            if (!in_array(strtolower($receiver->role), $allowed, true)) {
                return response()->json([
                    'error' => "{$sender->role} cannot message {$receiver->role}"
                ], 403);
            }
        }

        // CREATE MESSAGE
        $message = Message::create([
            'sender_id' => $validated['sender_id'],
            'message' => $validated['content']
        ]);

        // CREATE TARGETS
        foreach ($validated['targets'] as $target) {

            $messageTarget = MessageTarget::create([
                'message_id' => $message->id,
                'target_id' => $target['target_id'],
                'is_read' => false,
            ]);

            $messageTarget->load([
                'message.sender',
                'user'
            ]);

            $messageTarget->receiver_id = $target['target_id'];

            broadcast(new MessageSent($messageTarget));
        }

        $message->load([
            'sender',
            'targets.user',
            'targets.message'
        ]);

        return response()->json([
            'message' => 'Message sent successfully',
            'data' => $message
        ], 201);
    }

    public function show($id)
    {
        $message = Message::with(['targets.user'])
            ->findOrFail($id);

        return response()->json($message, 200);
    }

    public function update(Request $request, $id)
    {
        $message = Message::findOrFail($id);

        $validated = $request->validate([
            'content' => 'sometimes|string'
        ]);

        $message->update($validated);

        return response()->json([
            'message' => 'Message updated',
            'data' => $message
        ], 200);
    }

    public function destroy($id)
    {
        $message = Message::findOrFail($id);

        $message->delete();

        return response()->json([
            'message' => 'Message deleted'
        ], 200);
    }

    public function markAllAsRead()
    {
        $userId = Auth::id();

        MessageTarget::where('target_id', $userId)
            ->where('is_read', false)
            ->update([
                'is_read' => true,
                'read_at' => now()
            ]);

        return response()->json([
            'message' => 'All messages marked as read'
        ]);
    }

    public function chatUsers()
    {
        $currentUser = Auth::user();
        $roles = self::CHAT_RULES[strtolower($currentUser->role)] ?? [];

        return response()->json(
            \App\Models\User::whereIn('role', $roles)
                ->where('id', '!=', $currentUser->id)
                ->get()
        );
    }

    public function conversations()
    {
        $currentUser = Auth::user();

        if (!$currentUser) {
            return response()->json([
                'error' => 'Unauthorized'
            ], 401);
        }

        $currentUserId = $currentUser->id;

        $messages = MessageTarget::with([
            'message.sender',
            'user'
        ])
            ->where(function ($q) use ($currentUserId) {
                // RECEIVED
                $q->where('target_id', $currentUserId)
                    // SENT
                    ->orWhereHas(
                        'message',
                        function ($q2) use ($currentUserId) {
                            $q2->where('sender_id', $currentUserId);
                        }
                    );
            })
            ->get();

        $conversations = $messages->groupBy(
            function ($item) use ($currentUserId) {
                return $item->message->sender_id == $currentUserId
                    ? $item->target_id
                    : $item->message->sender_id;
            }
        )->map(function ($group) use ($currentUserId) {

            // Kuhanin ang pinakabagong message
            $sorted = $group->sortByDesc('message.created_at');
            $lastMessage = $sorted->first();

            // Kunin ang kausap
            $otherUser = $lastMessage->message->sender_id == $currentUserId
                ? $lastMessage->user
                : $lastMessage->message->sender;

            // Kung walang user (hal. na-delete), i-skip para hindi mag-crash
            if (!$otherUser) {
                return null;
            }

            return [
                'user' => $otherUser,
                'last_message' => $lastMessage->message->message,
                'last_sender_id' => $lastMessage->message->sender_id,
                'unread' => $group
                    ->where('target_id', $currentUserId)
                    ->where('is_read', false)
                    ->count(),
                'created_at' => $lastMessage->message->created_at
            ];
        })
            ->filter()
            ->sortByDesc('created_at')
            ->values();

        return response()->json($conversations);
    }

    public function frontDesk()
    {
        // Staff na may open shift sa inn (front desk)
        $shift = Shift::with('openedBy')
            ->where('department', 'inn')
            ->whereNull('closed_at')
            ->latest('opened_at')
            ->first();

        $staff = $shift?->openedBy;

        // Fallback sa admin kung walang naka-shift
        $user = $staff ?? User::whereRaw('LOWER(role) = ?', ['admin'])->first();

        return response()->json([
            'user' => $user,
            'is_fallback' => !$staff,
        ]);
    }

    public function support()
    {
        return response()->json([
            'user' => User::whereRaw('LOWER(role) = ?', ['admin'])->first(),
        ]);
    }
}
