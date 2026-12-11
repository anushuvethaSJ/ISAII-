<?php

namespace Database\Seeders;

use App\Models\QualityScorecard;
use App\Models\QualityScorecardCriterion;
use Illuminate\Database\Seeder;

class QualityScorecardSeeder extends Seeder
{
    public function run(): void
    {
        $scorecard = QualityScorecard::firstOrCreate(
            ['name' => 'Enterprise Telecalling QA Standard', 'version' => 1],
            [
                'organization_id' => null,
                'description' => 'Default 9-criterion enterprise call quality scorecard.',
                'passing_percentage' => 70.00,
                'is_default' => true,
                'is_active' => true,
            ]
        );

        if ($scorecard->criteria()->count() === 0) {
            $criteria = [
                ['sort_order' => 1, 'name' => 'Professional Greeting', 'max_score' => 10, 'weight' => 1.0],
                ['sort_order' => 2, 'name' => 'Customer Identification & Introduction', 'max_score' => 10, 'weight' => 1.0],
                ['sort_order' => 3, 'name' => 'Communication Clarity', 'max_score' => 10, 'weight' => 1.2],
                ['sort_order' => 4, 'name' => 'Product or Service Knowledge', 'max_score' => 15, 'weight' => 1.2],
                ['sort_order' => 5, 'name' => 'Customer Requirement Understanding', 'max_score' => 15, 'weight' => 1.2],
                ['sort_order' => 6, 'name' => 'Objection Handling', 'max_score' => 15, 'weight' => 1.2],
                ['sort_order' => 7, 'name' => 'Professional Behaviour', 'max_score' => 10, 'weight' => 1.0],
                ['sort_order' => 8, 'name' => 'Correct Information Provided', 'max_score' => 10, 'weight' => 1.2],
                ['sort_order' => 9, 'name' => 'Proper Call Closing', 'max_score' => 5, 'weight' => 1.0],
            ];

            foreach ($criteria as $c) {
                QualityScorecardCriterion::create(array_merge($c, ['scorecard_id' => $scorecard->id]));
            }
        }
    }
}
