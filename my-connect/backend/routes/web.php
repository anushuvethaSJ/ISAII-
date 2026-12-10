<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'system' => 'MY CONNECT Enterprise Tele-calling ERP & CRM API',
        'version' => '1.0.0-foundation',
        'status' => 'operational',
    ]);
});
