<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\Auth\ChangePasswordRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;

class ProfileController extends BaseApiController
{
    /**
     * Update user password securely.
     * PUT /api/v1/auth/password
     */
    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        $user = $request->user();

        $user->forceFill([
            'password' => Hash::make($request->input('new_password')),
            'must_change_password' => false,
        ])->save();

        // Optionally revoke other tokens to invalidate old sessions
        $currentTokenId = $user->currentAccessToken()?->id;
        if ($currentTokenId) {
            $user->tokens()->where('id', '!=', $currentTokenId)->delete();
        }

        return $this->sendResponse(
            data: null,
            message: 'Password updated successfully. Other device sessions have been revoked.'
        );
    }
}
