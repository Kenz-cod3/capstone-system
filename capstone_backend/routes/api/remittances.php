<?php

use App\Http\Controllers\RemittanceController;
use Illuminate\Support\Facades\Route;

Route::get('/remittances/preview', [RemittanceController::class, 'preview']);
Route::get('/remittances', [RemittanceController::class, 'index']);
Route::post('/remittances', [RemittanceController::class, 'store']);
Route::put('/remittances/{remittance}/receive', [RemittanceController::class, 'receive']);
Route::get('/remittances/summary', [RemittanceController::class, 'summary']);