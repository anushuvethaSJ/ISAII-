<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\Response;

abstract class BaseApiController extends Controller
{
    /**
     * Standard success JSON response.
     */
    protected function sendResponse(mixed $data = null, string $message = 'Success', int $statusCode = Response::HTTP_OK): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $data,
        ], $statusCode);
    }

    /**
     * Standard error JSON response.
     */
    protected function sendError(string $error, mixed $errorMessages = [], int $statusCode = Response::HTTP_BAD_REQUEST, ?string $errorCode = null): JsonResponse
    {
        $response = [
            'success' => false,
            'message' => $error,
            'code' => $errorCode ?: 'API_ERROR',
        ];

        if (!empty($errorMessages)) {
            $response['errors'] = $errorMessages;
        }

        return response()->json($response, $statusCode);
    }
}
