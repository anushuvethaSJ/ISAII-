<?php

namespace App\Enums;

enum UserStatus: string
{
    case ACTIVE = 'active';
    case INACTIVE = 'inactive';
    case SUSPENDED = 'suspended';

    public function label(): string
    {
        return match($this) {
            self::ACTIVE => 'Active',
            self::INACTIVE => 'Inactive / Deactivated',
            self::SUSPENDED => 'Suspended',
        };
    }

    public function canLogin(): bool
    {
        return $this === self::ACTIVE;
    }
}
