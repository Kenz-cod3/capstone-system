<?php

use Illuminate\Support\Facades\Route;

use App\Http\Controllers\CleaningLogController;
use App\Http\Controllers\HousekeeperController;
use App\Http\Controllers\RoomIncidentController;

/*
|--------------------------------------------------------------------------
| STAFF / ADMIN: GUEST DAMAGE FLAG
|--------------------------------------------------------------------------
*/

// Check kung may unsettled damage ang guest (gamit sa Walk-in screen)
Route::get('/incidents/guest-history', [
    RoomIncidentController::class,
    'guestHistory'
]);

// Unsettled damage ng LOGGED-IN guest lang (gamit sa Guest booking page)
Route::get('/incidents/my-unsettled', [
    RoomIncidentController::class,
    'myUnsettled'
]);

// Mark as settled (nabayaran na)
Route::put('/incidents/{id}/settle', [
    RoomIncidentController::class,
    'settle'
]);

// Set / update ang presyo ng damage
Route::put('/incidents/{id}/cost', [
    RoomIncidentController::class,
    'setCost'
]);

// Generate QR Ph para sa damage fee
Route::post('/incidents/{id}/pay-qr', [
    RoomIncidentController::class,
    'payQr'
]);

// Read-only: nabayaran na ba ang damage fee (para sa polling)
Route::get('/incidents/{id}/payment-status', [
    RoomIncidentController::class,
    'paymentStatus'
]);

// Notify guest by email (+ optional fee / message / resend)
Route::post('/incidents/{id}/notify-guest', [
    RoomIncidentController::class,
    'notifyGuest'
]);

/*
|--------------------------------------------------------------------------
| STAFF / ADMIN: ALL CLEANING LOGS
|--------------------------------------------------------------------------
| Params: housekeeper_id, room_id, per_page
*/

Route::get('/cleaning-logs', [
    CleaningLogController::class,
    'index'
]);

Route::prefix('housekeeper')->group(function () {

    /*
    |--------------------------------------------------------------------------
    | HOUSEKEEPER TASKS
    |--------------------------------------------------------------------------
    */

    Route::get('/tasks', [
        HousekeeperController::class,
        'tasks'
    ]);

    Route::post('/tasks/{id}/start', [
        HousekeeperController::class,
        'start'
    ]);

    Route::post('/tasks/{id}/complete', [
        HousekeeperController::class,
        'complete'
    ]);

    // CLEANING HISTORY (galing na sa cleaning_logs)
    Route::get('/history', [
        CleaningLogController::class,
        'history'
    ]);

    // SAVE EXPO PUSH TOKEN
    Route::post('/push-token', [
        HousekeeperController::class,
        'savePushToken'
    ]);

    /*
    |--------------------------------------------------------------------------
    | ROOM INCIDENTS
    |--------------------------------------------------------------------------
    */

    // GET ALL INCIDENTS
    Route::get('/incidents', [
        RoomIncidentController::class,
        'index'
    ]);

    // GET SINGLE INCIDENT
    Route::get('/incidents/{id}', [
        RoomIncidentController::class,
        'show'
    ]);

    // CREATE INCIDENT
    Route::post('/incidents', [
        RoomIncidentController::class,
        'store'
    ]);

    // UPDATE STATUS
    Route::put('/incidents/{id}/status', [
        RoomIncidentController::class,
        'updateStatus'
    ]);
});