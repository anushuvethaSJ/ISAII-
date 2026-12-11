<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\Branch;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class UserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $mumbaiBranch = Branch::where('code', 'BR-MUM-01')->first();
        $delhiBranch = Branch::where('code', 'BR-DEL-02')->first();
        $blrBranch = Branch::where('code', 'BR-BLR-03')->first();

        $defaultPassword = Hash::make('Password@123');

        $users = [
            // 1. Super Administrator (Global scope, no branch restriction)
            [
                'name' => 'Rajesh Sharma',
                'email' => 'superadmin@myconnect.com',
                'phone' => '+91 98200 11001',
                'employee_code' => 'EMP-SA-001',
                'role' => UserRole::SUPER_ADMIN,
                'status' => UserStatus::ACTIVE,
                'branch_id' => null,
                'password' => $defaultPassword,
                'email_verified_at' => now(),
            ],

            // 2. Branch Administrator (Mumbai Branch)
            [
                'name' => 'Pooja Verma',
                'email' => 'branchadmin.mum@myconnect.com',
                'phone' => '+91 98200 22002',
                'employee_code' => 'EMP-BA-010',
                'designation' => 'Branch Manager',
                'joining_date' => '2025-01-15',
                'role' => UserRole::BRANCH_ADMIN,
                'status' => UserStatus::ACTIVE,
                'organization_id' => $mumbaiBranch?->organization_id,
                'branch_id' => $mumbaiBranch?->id,
                'password' => $defaultPassword,
                'email_verified_at' => now(),
            ],

            // 3. Team Leader (Mumbai Branch)
            [
                'name' => 'Amit Patel',
                'email' => 'teamleader.mum@myconnect.com',
                'phone' => '+91 98200 33003',
                'employee_code' => 'EMP-TL-025',
                'designation' => 'Senior Team Leader',
                'joining_date' => '2025-03-01',
                'role' => UserRole::TEAM_LEADER,
                'status' => UserStatus::ACTIVE,
                'organization_id' => $mumbaiBranch?->organization_id,
                'branch_id' => $mumbaiBranch?->id,
                'password' => $defaultPassword,
                'email_verified_at' => now(),
            ],

            // 4. Employee / Telecaller (Mumbai Branch)
            [
                'name' => 'Sneha Iyer',
                'email' => 'telecaller1.mum@myconnect.com',
                'phone' => '+91 98200 44004',
                'employee_code' => 'EMP-TC-101',
                'designation' => 'Telecaller Executive',
                'joining_date' => '2025-06-10',
                'role' => UserRole::EMPLOYEE,
                'status' => UserStatus::ACTIVE,
                'organization_id' => $mumbaiBranch?->organization_id,
                'branch_id' => $mumbaiBranch?->id,
                'password' => $defaultPassword,
                'email_verified_at' => now(),
            ],

            // 5. Additional Employee (Delhi Branch)
            [
                'name' => 'Vikram Malhotra',
                'email' => 'telecaller.del@myconnect.com',
                'phone' => '+91 98100 55005',
                'employee_code' => 'EMP-TC-201',
                'designation' => 'Telecaller Executive',
                'joining_date' => '2025-07-01',
                'role' => UserRole::EMPLOYEE,
                'status' => UserStatus::ACTIVE,
                'organization_id' => $delhiBranch?->organization_id,
                'branch_id' => $delhiBranch?->id,
                'password' => $defaultPassword,
                'email_verified_at' => now(),
            ],

            // 6. Deactivated Account (for testing unauthorized / account-inactive middleware)
            [
                'name' => 'Inactive Test Account',
                'email' => 'inactive.user@myconnect.com',
                'phone' => '+91 98000 00000',
                'employee_code' => 'EMP-INACT-999',
                'designation' => 'Telecaller Executive',
                'joining_date' => '2025-02-01',
                'role' => UserRole::EMPLOYEE,
                'status' => UserStatus::INACTIVE,
                'organization_id' => $mumbaiBranch?->organization_id,
                'branch_id' => $mumbaiBranch?->id,
                'password' => $defaultPassword,
                'email_verified_at' => now(),
            ],
        ];

        foreach ($users as $userData) {
            User::updateOrCreate(['email' => $userData['email']], $userData);
        }

        // Assign Mumbai Branch Manager & link Mumbai Telecaller to Mumbai Team Leader
        $mumbaiAdmin = User::where('email', 'branchadmin.mum@myconnect.com')->first();
        if ($mumbaiBranch && $mumbaiAdmin) {
            $mumbaiBranch->update(['branch_manager_id' => $mumbaiAdmin->id]);
        }

        $mumbaiTL = User::where('email', 'teamleader.mum@myconnect.com')->first();
        if ($mumbaiTL) {
            User::where('email', 'telecaller1.mum@myconnect.com')
                ->update(['team_leader_id' => $mumbaiTL->id]);
        }
    }
}
