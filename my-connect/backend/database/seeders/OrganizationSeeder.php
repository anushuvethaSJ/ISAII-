<?php

namespace Database\Seeders;

use App\Models\Organization;
use Illuminate\Database\Seeder;

class OrganizationSeeder extends Seeder
{
    public function run(): void
    {
        $organizations = [
            [
                'organization_name' => 'MY CONNECT Enterprise Corp',
                'organization_code' => 'ORG-MC-01',
                'email' => 'corp@myconnect.com',
                'phone' => '+91 22 4900 0000',
                'address' => 'Level 14, One BKC, Bandra-Kurla Complex, Mumbai, Maharashtra 400051',
                'status' => 'active',
            ],
            [
                'organization_name' => 'Apex Financial Tele-Services',
                'organization_code' => 'ORG-APX-02',
                'email' => 'ops@apexfintech.in',
                'phone' => '+91 80 4400 9000',
                'address' => 'MG Road, Bengaluru, Karnataka 560001',
                'status' => 'active',
            ],
        ];

        foreach ($organizations as $org) {
            Organization::updateOrCreate(['organization_code' => $org['organization_code']], $org);
        }
    }
}
