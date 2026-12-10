<?php

namespace App\Services\Integrations\Storage;

use App\Models\Call;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

class PrivateRecordingStorageService implements SecureStorageInterface
{
    /**
     * Enforce recording access policy at the service level:
     * - Employees (telecallers) are NEVER permitted to stream/download recordings, even of their own calls.
     * - Super Admin: authorized globally.
     * - Branch Admin & Team Leader: authorized only within their own organization and branch.
     */
    public function canUserAccessRecording(User $actor, Call $call): bool
    {
        if ($actor->isEmployee()) {
            return false;
        }

        if ($actor->isSuperAdmin()) {
            return true;
        }

        return $actor->organization_id !== null
            && $actor->branch_id !== null
            && (int) $actor->organization_id === (int) $call->organization_id
            && (int) $actor->branch_id === (int) $call->branch_id;
    }
    public function resolveDiskName(): string
    {
        $configured = (string) config('integrations.storage.disk', 'local');
        $disks = config('filesystems.disks', []);

        if ($configured === 's3' && !empty(config('filesystems.disks.s3.bucket')) && !empty(config('filesystems.disks.s3.key'))) {
            return 's3';
        }

        if (isset($disks[$configured])) {
            return $configured;
        }

        return 'local';
    }

    public function storeSecurely(string $filePath, mixed $content, string $visibility = 'private'): string
    {
        $disk = $this->resolveDiskName();
        Storage::disk($disk)->put($filePath, $content, ['visibility' => $visibility]);
        return $filePath;
    }

    public function getTemporarySignedUrl(string $storageKey, int $expirySeconds = 300): string
    {
        $disk = $this->resolveDiskName();
        if ($disk === 's3') {
            return Storage::disk($disk)->temporaryUrl($storageKey, now()->addSeconds($expirySeconds));
        }

        return URL::temporarySignedRoute(
            'calls.recording.stream',
            now()->addSeconds($expirySeconds),
            ['id' => basename($storageKey)]
        );
    }

    public function delete(string $storageKey): bool
    {
        $disk = $this->resolveDiskName();
        return Storage::disk($disk)->delete($storageKey);
    }

    public function exists(string $storageKey): bool
    {
        $disk = $this->resolveDiskName();
        return Storage::disk($disk)->exists($storageKey);
    }

    public function getContent(string $storageKey): ?string
    {
        $disk = $this->resolveDiskName();
        if (!Storage::disk($disk)->exists($storageKey)) {
            return null;
        }
        return Storage::disk($disk)->get($storageKey);
    }

    /**
     * Download recording from vendor URL into private storage (idempotent).
     */
    public function ingestFromVendorUrl(Call $call, ?string $vendorUrl): Call
    {
        // Prevent duplicate ingestion if already stored in private storage
        if (
            $call->recording_status === 'available'
            && !empty($call->recording_storage_path)
            && $this->exists($call->recording_storage_path)
        ) {
            return $call;
        }

        if (empty($vendorUrl)) {
            return $call;
        }

        try {
            $request = Http::timeout(20);

            if ($call->provider === 'exotel') {
                $key = config('integrations.telephony.providers.exotel.api_key');
                $token = config('integrations.telephony.providers.exotel.api_token');
                if ($key && $token && str_contains($vendorUrl, 'exotel')) {
                    $request = $request->withBasicAuth($key, $token);
                }
            } elseif ($call->provider === 'plivo') {
                $authId = config('integrations.telephony.providers.plivo.auth_id');
                $authToken = config('integrations.telephony.providers.plivo.auth_token');
                if ($authId && $authToken && str_contains($vendorUrl, 'plivo')) {
                    $request = $request->withBasicAuth($authId, $authToken);
                }
            }

            $response = $request->get($vendorUrl);
            if (!$response->successful() || empty($response->body())) {
                $call->update([
                    'recording_status' => 'failed',
                    'recording_error' => 'Provider recording download failed (HTTP ' . $response->status() . ').',
                ]);
                return $call;
            }

            $bytes = $response->body();
            $mime = $response->header('Content-Type') ?: 'audio/mpeg';
            $ext = str_contains($mime, 'wav') ? 'wav' : 'mp3';
            $prefix = trim((string) config('integrations.storage.call_recordings_prefix', 'call-recordings/'), '/');
            $orgSeg = 'org-' . ($call->organization_id ?? 0);
            $branchSeg = 'branch-' . ($call->branch_id ?? 0);
            $path = "{$prefix}/{$orgSeg}/{$branchSeg}/{$call->call_code}.{$ext}";

            $this->storeSecurely($path, $bytes, 'private');

            $call->update([
                'recording_status' => 'available',
                'recording_storage_path' => $path,
                'recording_mime_type' => $mime,
                'recording_size_bytes' => strlen($bytes),
                'recording_duration_seconds' => $call->recording_duration_seconds ?: $call->duration_seconds,
                'recording_error' => null,
            ]);
        } catch (\Throwable $e) {
            $call->update([
                'recording_status' => 'failed',
                'recording_error' => $e->getMessage(),
            ]);
        }

        return $call->fresh();
    }
}
