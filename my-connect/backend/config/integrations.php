<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third-Party Enterprise Telephony Integration
    |--------------------------------------------------------------------------
    | Prepared for Part 2 & Part 3 (Exotel, Plivo)
    */
    'telephony' => [
        'default' => env('TELEPHONY_PROVIDER', 'exotel'),
        'incoming_virtual_number' => env('TELEPHONY_INCOMING_VIRTUAL_NUMBER'),
        'outgoing_virtual_number' => env('TELEPHONY_OUTGOING_VIRTUAL_NUMBER'),
        'webhook_secret' => env('TELEPHONY_WEBHOOK_SECRET'),

        'providers' => [
            'exotel' => [
                'api_key' => env('EXOTEL_API_KEY'),
                'api_token' => env('EXOTEL_API_TOKEN'),
                'subdomain' => env('EXOTEL_SUBDOMAIN', 'api.exotel.com'),
                'account_sid' => env('EXOTEL_ACCOUNT_SID'),
                'caller_id' => env('EXOTEL_CALLER_ID'),
            ],
            'plivo' => [
                'auth_id' => env('PLIVO_AUTH_ID'),
                'auth_token' => env('PLIVO_AUTH_TOKEN'),
                'caller_id' => env('PLIVO_CALLER_ID'),
            ],
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Mobile App & Push Notifications (Flutter & Firebase)
    |--------------------------------------------------------------------------
    */
    'fcm' => [
        'project_id' => env('FIREBASE_PROJECT_ID'),
        'credentials_file' => env('FIREBASE_CREDENTIALS_PATH'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Encrypted Private Storage (AWS S3)
    |--------------------------------------------------------------------------
    */
    'storage' => [
        'disk' => env('SECURE_STORAGE_DISK', 's3_private'),
        'call_recordings_prefix' => 'call-recordings/',
        'signed_url_ttl' => env('S3_SIGNED_URL_TTL', 300), // 5 minutes
    ],
];
