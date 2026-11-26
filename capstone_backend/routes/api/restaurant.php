<?php

use Illuminate\Support\Facades\Route;

use App\Http\Controllers\{
    MenuItemController,
    OrderController,
    OrderItemController,
    OrderPaymentController,
    OrderQrController
};

Route::apiResource('menu-items', MenuItemController::class);

Route::get(
    'menu-items-available',
    [MenuItemController::class, 'available']
);

// Dapat NASA ITAAS ng apiResource('orders') ang mga ito, kung hindi ay mababasa
// ang "shift-summary" / "stats" bilang {order} at 404 ang lalabas
Route::get(
    'orders/shift-summary',
    [OrderController::class, 'shiftSummary']
);

Route::get(
    'orders/stats',
    [OrderController::class, 'stats']
);

Route::apiResource('orders', OrderController::class);

Route::apiResource(
    'order-items',
    OrderItemController::class
);

Route::apiResource(
    'order-payments',
    OrderPaymentController::class
);

// Restaurant QRPH
Route::post(
    'orders/{order}/qrph',
    [OrderQrController::class, 'createQr']
);

Route::get(
    'orders/qr-status/{paymentIntentId}',
    [OrderQrController::class, 'checkStatus']
);

Route::post(
    'orders/qr-webhook',
    [OrderQrController::class, 'webhook']
);