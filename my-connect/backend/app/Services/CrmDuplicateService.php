<?php

namespace App\Services;

use App\Models\Customer;
use Illuminate\Support\Collection;

class CrmDuplicateService
{
    /**
     * Find potential duplicate customers within the same organization
     * matching primary phone, alternate phone, or email.
     */
    public function findDuplicateCustomers(
        int $organizationId,
        ?string $phone,
        ?string $alternatePhone = null,
        ?string $email = null,
        ?int $ignoreCustomerId = null
    ): Collection {
        $phones = array_values(array_filter(array_unique([
            $this->normalizePhone($phone),
            $this->normalizePhone($alternatePhone),
        ])));

        $normalizedEmail = $email ? strtolower(trim($email)) : null;

        if (empty($phones) && !$normalizedEmail) {
            return collect();
        }

        $query = Customer::query()
            ->with(['branch:id,name,code'])
            ->where('organization_id', $organizationId);

        if ($ignoreCustomerId) {
            $query->where('id', '!=', $ignoreCustomerId);
        }

        $query->where(function ($q) use ($phones, $normalizedEmail) {
            if (!empty($phones)) {
                $q->whereIn('phone', $phones)
                    ->orWhereIn('alternate_phone', $phones);
            }
            if ($normalizedEmail) {
                $q->orWhereRaw('LOWER(email) = ?', [$normalizedEmail]);
            }
        });

        return $query->limit(10)->get();
    }

    public function normalizePhone(?string $phone): ?string
    {
        if (!$phone) {
            return null;
        }
        $trimmed = trim($phone);
        return $trimmed !== '' ? $trimmed : null;
    }
}
