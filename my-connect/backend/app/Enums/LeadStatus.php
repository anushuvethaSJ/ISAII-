<?php

namespace App\Enums;

enum LeadStatus: string
{
    case NEW = 'new';
    case ASSIGNED = 'assigned';
    case CONTACTED = 'contacted';
    case INTERESTED = 'interested';
    case NOT_INTERESTED = 'not_interested';
    case FOLLOW_UP = 'follow_up';
    case CONVERTED = 'converted';
    case LOST = 'lost';

    public function label(): string
    {
        return match ($this) {
            self::NEW => 'New',
            self::ASSIGNED => 'Assigned',
            self::CONTACTED => 'Contacted',
            self::INTERESTED => 'Interested',
            self::NOT_INTERESTED => 'Not Interested',
            self::FOLLOW_UP => 'Follow-up',
            self::CONVERTED => 'Converted',
            self::LOST => 'Lost',
        };
    }

    /**
     * Allowed next statuses in the lead lifecycle.
     *
     * @return array<int, LeadStatus>
     */
    public function allowedTransitions(): array
    {
        return match ($this) {
            self::NEW => [self::ASSIGNED, self::CONTACTED, self::LOST],
            self::ASSIGNED => [self::CONTACTED, self::INTERESTED, self::NOT_INTERESTED, self::FOLLOW_UP, self::CONVERTED, self::LOST],
            self::CONTACTED => [self::INTERESTED, self::NOT_INTERESTED, self::FOLLOW_UP, self::CONVERTED, self::LOST],
            self::INTERESTED => [self::FOLLOW_UP, self::CONVERTED, self::NOT_INTERESTED, self::LOST],
            self::FOLLOW_UP => [self::CONTACTED, self::INTERESTED, self::NOT_INTERESTED, self::CONVERTED, self::LOST],
            self::NOT_INTERESTED => [self::FOLLOW_UP, self::INTERESTED, self::LOST],
            self::LOST => [self::FOLLOW_UP, self::ASSIGNED],
            self::CONVERTED => [],
        };
    }

    public function canTransitionTo(LeadStatus $next, bool $isAdmin = false): bool
    {
        if ($this === $next) {
            return true;
        }

        // Admins can reopen converted/lost leads if needed
        if ($isAdmin && $this === self::CONVERTED && $next === self::FOLLOW_UP) {
            return true;
        }

        return in_array($next, $this->allowedTransitions(), true);
    }
}
