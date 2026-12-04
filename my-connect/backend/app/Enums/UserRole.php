<?php

namespace App\Enums;

enum UserRole: string
{
    case SUPER_ADMIN = 'super_admin';
    case BRANCH_ADMIN = 'branch_admin';
    case TEAM_LEADER = 'team_leader';
    case EMPLOYEE = 'employee';

    public function label(): string
    {
        return match($this) {
            self::SUPER_ADMIN => 'Super Administrator',
            self::BRANCH_ADMIN => 'Branch Administrator',
            self::TEAM_LEADER => 'Team Leader',
            self::EMPLOYEE => 'Employee / Telecaller',
        };
    }

    /**
     * Role hierarchy level: higher number = greater authority.
     */
    public function hierarchy(): int
    {
        return match($this) {
            self::SUPER_ADMIN => 40,
            self::BRANCH_ADMIN => 30,
            self::TEAM_LEADER => 20,
            self::EMPLOYEE => 10,
        };
    }

    /**
     * Check if this role can manage target role.
     */
    public function canManage(UserRole $targetRole): bool
    {
        return $this->hierarchy() > $targetRole->hierarchy();
    }

    /**
     * Default redirect path after login.
     */
    public function dashboardRoute(): string
    {
        return match($this) {
            self::SUPER_ADMIN => '/dashboard/super-admin',
            self::BRANCH_ADMIN => '/dashboard/branch-admin',
            self::TEAM_LEADER => '/dashboard/team-leader',
            self::EMPLOYEE => '/dashboard/employee',
        };
    }
}
