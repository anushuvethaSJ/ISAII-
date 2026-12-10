<?php

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\Organization;
use Illuminate\Database\Seeder;

class BranchSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $primaryOrg = Organization::where('organization_code', 'ORG-MC-01')->first();

        $branches = [
            [
                'organization_id' => $primaryOrg?->id,
                'name' => 'Mumbai Corporate Headquarters',
                'code' => 'BR-MUM-01',
                'city' => 'Mumbai',
                'state' => 'Maharashtra',
                'pincode' => '400051',
                'address' => 'Floor 12, Tower B, Bandra-Kurla Complex (BKC)',
                'contact_phone' => '+91 22 4900 1000',
                'contact_email' => 'mumbai.ops@myconnect.com',
                'status' => 'active',
            ],
            [
                'organization_id' => $primaryOrg?->id,
                'name' => 'Delhi North Regional Office',
                'code' => 'BR-DEL-02',
                'city' => 'New Delhi',
                'state' => 'Delhi',
                'pincode' => '110001',
                'address' => 'Connaught Place, Barakhamba Road',
                'contact_phone' => '+91 11 2300 2000',
                'contact_email' => 'delhi.ops@myconnect.com',
                'status' => 'active',
            ],
            [
                'organization_id' => $primaryOrg?->id,
                'name' => 'Bengaluru Tech & Call Operations',
                'code' => 'BR-BLR-03',
                'city' => 'Bengaluru',
                'state' => 'Karnataka',
                'pincode' => '560100',
                'address' => 'Electronic City Phase 1, Hosur Road',
                'contact_phone' => '+91 80 4100 3000',
                'contact_email' => 'bengaluru.ops@myconnect.com',
                'status' => 'active',
            ],
        ];

        foreach ($branches as $branch) {
            Branch::updateOrCreate(
                ['organization_id' => $branch['organization_id'], 'code' => $branch['code']],
                $branch
            );
        }
    }
}
