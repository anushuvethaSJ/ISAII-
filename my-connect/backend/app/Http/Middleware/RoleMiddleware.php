<?php

namespace App\Http\Middleware;

use App\Enums\UserRole;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RoleMiddleware
{
    /**
     * Handle an incoming request and enforce role authorization.
     *
     * Usage in routes: ->middleware('role:super_admin') or ->middleware('role:super_admin,branch_admin')
     *
     * @param string ...$roles
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated.',
                'code' => 'UNAUTHENTICATED',
            ], Response::HTTP_UNAUTHORIZED);
        }

        // Convert role string arguments to an array
        $allowedRoles = [];
        foreach ($roles as $roleStr) {
            foreach (explode(',', $roleStr) as $r) {
                $trimmed = trim($r);
                if ($trimmed !== '') {
                    $allowedRoles[] = $trimmed;
                }
            }
        }

        if (!$user->hasRole($allowedRoles)) {
            return response()->json([
                'success' => false,
                'message' => 'Access Denied: You do not possess the required role permissions to perform this action.',
                'code' => 'FORBIDDEN_ROLE',
                'required_roles' => $allowedRoles,
                'current_role' => $user->role->value,
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}
