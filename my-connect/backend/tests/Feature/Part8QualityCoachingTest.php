<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use App\Models\Branch;
use App\Models\Call;
use App\Models\CallEvaluation;
use App\Models\CoachingSession;
use App\Models\Customer;
use App\Models\Organization;
use App\Models\QualityScorecard;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class Part8QualityCoachingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    protected function loginAs(string $email): string
    {
        $this->app['auth']->forgetGuards();
        $res = $this->postJson('/api/v1/auth/login', [
            'email' => $email,
            'password' => 'Password@123',
        ]);
        $res->assertStatus(200);
        return $res->json('data.token');
    }

    protected function authGet(string $token, string $uri)
    {
        $this->app['auth']->forgetGuards();
        return $this->withHeader('Authorization', "Bearer {$token}")->getJson($uri);
    }

    protected function authPost(string $token, string $uri, array $data = [])
    {
        $this->app['auth']->forgetGuards();
        return $this->withHeader('Authorization', "Bearer {$token}")->postJson($uri, $data);
    }

    protected function authPatch(string $token, string $uri, array $data = [])
    {
        $this->app['auth']->forgetGuards();
        return $this->withHeader('Authorization', "Bearer {$token}")->patchJson($uri, $data);
    }

    protected function makeCompletedCall(User $emp, string $code = 'CALL-QA-1', string $status = 'completed'): Call
    {
        $cust = Customer::create([
            'customer_code' => 'CUST-' . $code,
            'organization_id' => $emp->organization_id,
            'branch_id' => $emp->branch_id,
            'name' => 'QA Customer ' . $code,
            'phone' => '+9198000' . rand(10000, 99999),
            'status' => 'active',
        ]);

        return Call::create([
            'call_code' => $code,
            'organization_id' => $emp->organization_id,
            'branch_id' => $emp->branch_id,
            'employee_id' => $emp->id,
            'customer_id' => $cust->id,
            'direction' => 'outbound',
            'status' => $status,
            'agent_phone' => '+918000000001',
            'customer_phone' => $cust->phone,
            'duration_seconds' => 120,
            'recording_status' => 'not_available',
        ]);
    }

    public function test_empty_datasets_quality_overview_and_seeded_default_scorecard(): void
    {
        $token = $this->loginAs('superadmin@myconnect.com');

        $this->authGet($token, '/api/v1/quality/overview')
            ->assertStatus(200)
            ->assertJsonPath('data.summary.total_calls_evaluated', 0)
            ->assertJsonPath('data.summary.average_quality_score', null)
            ->assertJsonPath('data.summary.passing_percentage', 0);

        $scorecardsRes = $this->authGet($token, '/api/v1/quality/scorecards?active_only=1')
            ->assertStatus(200);

        $cards = $scorecardsRes->json('data');
        $this->assertNotEmpty($cards);
        $this->assertCount(9, $cards[0]['criteria']);
    }

    public function test_weighted_scoring_boundaries_ineligible_call_and_reevaluation_history(): void
    {
        $adminToken = $this->loginAs('superadmin@myconnect.com');
        $empMum = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();

        $completedCall = $this->makeCompletedCall($empMum, 'QA-101', 'completed');
        $missedCall = $this->makeCompletedCall($empMum, 'QA-102', 'missed');

        // Create custom 2-criterion scorecard with unequal weights (40% and 60%)
        $scRes = $this->authPost($adminToken, '/api/v1/quality/scorecards', [
            'name' => 'Weighted Test Card',
            'passing_percentage' => 70,
            'criteria' => [
                ['name' => 'Greeting', 'max_score' => 10, 'weight' => 4],
                ['name' => 'Closing', 'max_score' => 20, 'weight' => 6],
            ],
        ])->assertStatus(201);

        $scorecardId = $scRes->json('data.id');
        $c1 = $scRes->json('data.criteria.0.id');
        $c2 = $scRes->json('data.criteria.1.id');

        // Score outside max_score boundary -> 422
        $this->authPost($adminToken, '/api/v1/quality/evaluations', [
            'call_id' => $completedCall->id,
            'scorecard_id' => $scorecardId,
            'scores' => [
                ['criterion_id' => $c1, 'assigned_score' => 15],
                ['criterion_id' => $c2, 'assigned_score' => 20],
            ],
        ])->assertStatus(422);

        // Ineligible call (missed) -> 422
        $this->authPost($adminToken, '/api/v1/quality/evaluations', [
            'call_id' => $missedCall->id,
            'scorecard_id' => $scorecardId,
            'scores' => [
                ['criterion_id' => $c1, 'assigned_score' => 10],
                ['criterion_id' => $c2, 'assigned_score' => 20],
            ],
        ])->assertStatus(422);

        // Valid evaluation: Greeting 10/10 (weight 4) + Closing 14/20 (weight 6) = (40+84)/(40+120) = 77.5% -> passed
        $eval1 = $this->authPost($adminToken, '/api/v1/quality/evaluations', [
            'call_id' => $completedCall->id,
            'scorecard_id' => $scorecardId,
            'general_feedback' => 'Good call.',
            'scores' => [
                ['criterion_id' => $c1, 'assigned_score' => 10, 'remarks' => 'Good'],
                ['criterion_id' => $c2, 'assigned_score' => 14, 'remarks' => 'Solid closing'],
            ],
        ])->assertStatus(201);

        $this->assertEquals(77.5, (float) $eval1->json('data.percentage'));
        $this->assertEquals('passed', $eval1->json('data.status'));

        // Duplicate evaluation without is_re_evaluation -> 422
        $this->authPost($adminToken, '/api/v1/quality/evaluations', [
            'call_id' => $completedCall->id,
            'scorecard_id' => $scorecardId,
            'scores' => [
                ['criterion_id' => $c1, 'assigned_score' => 5],
                ['criterion_id' => $c2, 'assigned_score' => 10],
            ],
        ])->assertStatus(422);

        // Explicit re-evaluation preserves history (2 evaluations total)
        $eval2 = $this->authPost($adminToken, '/api/v1/quality/evaluations', [
            'call_id' => $completedCall->id,
            'scorecard_id' => $scorecardId,
            'is_re_evaluation' => true,
            'scores' => [
                ['criterion_id' => $c1, 'assigned_score' => 5],
                ['criterion_id' => $c2, 'assigned_score' => 10],
            ],
        ])->assertStatus(201);

        $this->assertEquals(50.0, (float) $eval2->json('data.percentage'));
        $this->assertEquals('failed', $eval2->json('data.status'));
        $this->assertEquals(2, CallEvaluation::where('call_id', $completedCall->id)->count());
    }

    public function test_scorecard_version_preservation_on_historical_evaluations(): void
    {
        $adminToken = $this->loginAs('superadmin@myconnect.com');
        $empMum = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();
        $call = $this->makeCompletedCall($empMum, 'QA-VER-1');

        $scRes = $this->authPost($adminToken, '/api/v1/quality/scorecards', [
            'name' => 'Versioned Card',
            'passing_percentage' => 70,
            'criteria' => [
                ['name' => 'Clarity', 'max_score' => 10, 'weight' => 5],
            ],
        ])->assertStatus(201);

        $cardId = $scRes->json('data.id');
        $critId = $scRes->json('data.criteria.0.id');

        $evalRes = $this->authPost($adminToken, '/api/v1/quality/evaluations', [
            'call_id' => $call->id,
            'scorecard_id' => $cardId,
            'scores' => [['criterion_id' => $critId, 'assigned_score' => 8]],
        ])->assertStatus(201);

        $evalId = $evalRes->json('data.id');
        $this->assertEquals(1, $evalRes->json('data.scorecard_version'));

        // Update scorecard with new criteria -> creates v2, leaves v1 evaluation untouched
        $updRes = $this->authPatch($adminToken, "/api/v1/quality/scorecards/{$cardId}", [
            'passing_percentage' => 90,
            'criteria' => [
                ['name' => 'Updated Clarity', 'max_score' => 20, 'weight' => 5],
            ],
        ])->assertStatus(200);

        $this->assertEquals(2, $updRes->json('data.version'));

        $oldEval = CallEvaluation::with('scores')->findOrFail($evalId);
        $this->assertEquals(1, $oldEval->scorecard_version);
        $this->assertEquals(80.0, (float) $oldEval->percentage);
        $this->assertEquals('passed', $oldEval->status);
        $this->assertEquals('Clarity', $oldEval->scores->first()->criterion_name);
    }

    public function test_rbac_isolation_and_employee_recording_restriction(): void
    {
        $adminToken = $this->loginAs('superadmin@myconnect.com');
        $empMum = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();
        $empDel = User::where('email', 'telecaller.del@myconnect.com')->firstOrFail();
        $branchAdminMum = User::where('email', 'branchadmin.mum@myconnect.com')->firstOrFail();
        $tlMum = User::where('email', 'teamleader.mum@myconnect.com')->firstOrFail();

        // Create second organization for cross-org test
        $org2 = Organization::create([
            'organization_name' => 'Other Org',
            'organization_code' => 'ORG-OTHER',
            'email' => 'other@org.com',
            'status' => 'active',
        ]);
        $branchOrg2 = Branch::create([
            'organization_id' => $org2->id,
            'name' => 'Org2 Branch',
            'code' => 'BR-ORG2-01',
            'city' => 'Pune',
            'status' => 'active',
        ]);
        $empOrg2 = User::create([
            'name' => 'Org2 Agent',
            'email' => 'agent.org2@myconnect.com',
            'password' => 'Password@123',
            'role' => 'employee',
            'organization_id' => $org2->id,
            'branch_id' => $branchOrg2->id,
            'employee_code' => 'EMP-ORG2-1',
            'status' => 'active',
        ]);

        $callMum = $this->makeCompletedCall($empMum, 'QA-ISO-MUM');
        $callDel = $this->makeCompletedCall($empDel, 'QA-ISO-DEL');
        $callOrg2 = $this->makeCompletedCall($empOrg2, 'QA-ISO-ORG2');

        $card = QualityScorecard::with('criteria')->where('is_default', true)->firstOrFail();
        $scores = $card->criteria->map(fn ($c) => ['criterion_id' => $c->id, 'assigned_score' => $c->max_score])->all();

        $evalMumId = $this->authPost($adminToken, '/api/v1/quality/evaluations', [
            'call_id' => $callMum->id,
            'scorecard_id' => $card->id,
            'scores' => $scores,
        ])->assertStatus(201)->json('data.id');

        $evalDelId = $this->authPost($adminToken, '/api/v1/quality/evaluations', [
            'call_id' => $callDel->id,
            'scorecard_id' => $card->id,
            'scores' => $scores,
        ])->assertStatus(201)->json('data.id');

        $evalOrg2Id = $this->authPost($adminToken, '/api/v1/quality/evaluations', [
            'call_id' => $callOrg2->id,
            'scorecard_id' => $card->id,
            'scores' => $scores,
        ])->assertStatus(201)->json('data.id');

        // Employee Mumbai: can see own evaluation, forbidden on Delhi eval, reviews, scorecards, and recording stream
        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');
        $this->authGet($empToken, '/api/v1/quality/my-evaluations')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.data');

        $this->authGet($empToken, "/api/v1/quality/evaluations/{$evalMumId}")->assertStatus(200);
        $this->authGet($empToken, "/api/v1/quality/evaluations/{$evalDelId}")->assertStatus(403);
        $this->authGet($empToken, '/api/v1/quality/reviews')->assertStatus(403);
        $this->authPost($empToken, '/api/v1/quality/scorecards', ['name' => 'Unauthorized', 'passing_percentage' => 70, 'criteria' => [['name' => 'A', 'max_score' => 10]]])->assertStatus(403);
        $this->authGet($empToken, "/api/v1/calls/{$callMum->id}/recording/stream")->assertStatus(403);

        // Branch Admin Mumbai: can access Mumbai eval, cannot access Delhi or Org2 evaluations
        $baMumToken = $this->loginAs($branchAdminMum->email);
        $this->authGet($baMumToken, "/api/v1/quality/evaluations/{$evalMumId}")->assertStatus(200);
        $this->authGet($baMumToken, "/api/v1/quality/evaluations/{$evalDelId}")->assertStatus(403);
        $this->authGet($baMumToken, "/api/v1/quality/evaluations/{$evalOrg2Id}")->assertStatus(403);

        // Team Leader Mumbai: cannot access Delhi or Org2 evaluations
        $tlMumToken = $this->loginAs($tlMum->email);
        $this->authGet($tlMumToken, "/api/v1/quality/evaluations/{$evalDelId}")->assertStatus(403);
        $this->authGet($tlMumToken, "/api/v1/quality/evaluations/{$evalOrg2Id}")->assertStatus(403);
    }

    public function test_dispute_and_coaching_workflows_with_linked_task_and_audit_logs(): void
    {
        $adminToken = $this->loginAs('superadmin@myconnect.com');
        $empMum = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();
        $call = $this->makeCompletedCall($empMum, 'QA-COACH-1');

        $card = QualityScorecard::with('criteria')->where('is_default', true)->firstOrFail();
        $scores = $card->criteria->map(fn ($c) => ['criterion_id' => $c->id, 'assigned_score' => 5])->all();

        $evalId = $this->authPost($adminToken, '/api/v1/quality/evaluations', [
            'call_id' => $call->id,
            'scorecard_id' => $card->id,
            'scores' => $scores,
        ])->assertStatus(201)->json('data.id');

        // Employee submits dispute
        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');
        $disputeRes = $this->authPost($empToken, "/api/v1/quality/evaluations/{$evalId}/disputes", [
            'reason' => 'Customer audio dropped during objection handling.',
        ])->assertStatus(201);

        $disputeId = $disputeRes->json('data.id');
        $this->assertEquals('pending', $disputeRes->json('data.status'));

        // Employee cannot resolve their own dispute
        $this->authPatch($empToken, "/api/v1/quality/disputes/{$disputeId}", [
            'status' => 'accepted',
            'resolution_comments' => 'Self-approved',
        ])->assertStatus(403);

        // Super Admin resolves dispute
        $this->authPatch($adminToken, "/api/v1/quality/disputes/{$disputeId}", [
            'status' => 'resolved',
            'resolution_comments' => 'Reviewed call metadata and adjusted coaching plan.',
        ])->assertStatus(200)->assertJsonPath('data.status', 'resolved');

        // Super Admin assigns coaching linked to evaluation -> creates Task
        $coachRes = $this->authPost($adminToken, '/api/v1/coaching', [
            'employee_id' => $empMum->id,
            'evaluation_id' => $evalId,
            'title' => 'Objection Handling Drill',
            'improvement_areas' => 'Objection handling and closing',
            'coaching_goals' => 'Score >= 80% on next 3 calls',
            'due_at' => now()->addDays(5)->toDateString(),
        ])->assertStatus(201);

        $coachingId = $coachRes->json('data.id');
        $taskId = $coachRes->json('data.task_id');
        $this->assertNotNull($taskId);

        // Employee acknowledges coaching
        $this->authPatch($empToken, "/api/v1/coaching/{$coachingId}", [
            'employee_response' => 'Will practice objection scripts daily.',
            'acknowledge' => true,
        ])->assertStatus(200);

        $session = CoachingSession::findOrFail($coachingId);
        $this->assertNotNull($session->acknowledged_at);

        // Manager marks coaching completed -> syncs linked Task to completed
        $this->authPatch($adminToken, "/api/v1/coaching/{$coachingId}", [
            'status' => 'completed',
        ])->assertStatus(200)->assertJsonPath('data.status', 'completed');

        $this->assertEquals('completed', Task::findOrFail($taskId)->status);

        // Overview analytics reflects evaluation, dispute, and coaching completion
        $this->authGet($adminToken, '/api/v1/quality/overview')
            ->assertStatus(200)
            ->assertJsonPath('data.summary.total_calls_evaluated', 1)
            ->assertJsonPath('data.summary.coaching_total', 1)
            ->assertJsonPath('data.summary.coaching_completion_rate', 100)
            ->assertJsonPath('data.dispute_stats.resolved', 1);

        // Verify audit logs were recorded
        $this->assertTrue(DB::table('auth_activity_logs')->where('event', 'call_evaluated')->exists());
        $this->assertTrue(DB::table('auth_activity_logs')->where('event', 'coaching_session_created')->exists());
    }
}
