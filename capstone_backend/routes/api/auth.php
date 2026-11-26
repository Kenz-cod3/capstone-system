
<?php

use Illuminate\Support\Facades\Route;
use Illuminate\Http\Request;
use App\Http\Controllers\AuthController;

Route::prefix('auth')->group(function () {

    // PUBLIC ROUTES
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/mobile/login', [AuthController::class, 'mobileLogin']);
    Route::post('/login', [AuthController::class, 'adminLogin']);

    Route::post('/verify-otp', [AuthController::class, 'verifyOtp'])
        ->middleware('throttle:5,1');

    Route::post('/resend-otp', [AuthController::class, 'resendOtp'])
        ->middleware('throttle:3,1');

    // WEB PASSWORD RESET — KEEP EXISTING FUNCTION
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])
        ->middleware('throttle:5,1');

    // MOBILE PASSWORD RESET — NEW FUNCTION
    Route::post('/forgot-password-mobile', [AuthController::class, 'forgotPasswordMobile'])
        ->middleware('throttle:5,1');

    // VERIFY MOBILE PASSWORD RESET OTP
    Route::post('/verify-password-reset-otp', [
        AuthController::class,
        'verifyPasswordResetOtp'
    ])->middleware('throttle:5,1');

    // SHARED RESET PASSWORD ENDPOINT
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])
        ->middleware('throttle:5,1');

    // PROTECTED ROUTES
    Route::middleware('auth:sanctum')->group(function () {

        Route::post('/logout', [AuthController::class, 'logout']);

        Route::get('/me', [AuthController::class, 'me']);
    });
});


// use Illuminate\Support\Facades\Route;
// use Illuminate\Http\Request;
// use App\Http\Controllers\AuthController;

// Route::prefix('auth')->group(function () {

//     // PUBLIC ROUTES
//     Route::post('/register', [AuthController::class, 'register']);
//     // Route::post('/login', [AuthController::class, 'login']);
//     Route::post('/mobile/login', [AuthController::class, 'mobileLogin']);
//     Route::post('/login', [AuthController::class, 'adminLogin']);

//     Route::post('/verify-otp', [AuthController::class, 'verifyOtp']);

//     // PROTECTED ROUTES (need token)
//     Route::middleware('auth:sanctum')->group(function () {

//         // LOGOUT
//         Route::post('/logout', function (Request $request) {
//             // delete current token
//             $request->user()->currentAccessToken()->delete();

//             return response()->json([
//                 'message' => 'Logged out successfully'
//             ]);
//         });

//         // OPTIONAL: GET CURRENT USER
//         Route::get('/me', function (Request $request) {
//             return response()->json($request->user());
//         });
//     });
// });