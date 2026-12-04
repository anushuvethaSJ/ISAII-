<?php

namespace App\Services\Integrations\Storage;

/**
 * Enterprise Secure Storage Provider Contract (AWS S3 Private Bucket).
 */
interface SecureStorageInterface
{
    /**
     * Store sensitive asset (e.g. call audio, KYC proof) in encrypted S3 bucket.
     */
    public function storeSecurely(string $filePath, mixed $content, string $visibility = 'private'): string;

    /**
     * Generate a temporary pre-signed URL expiring in N seconds.
     */
    public function getTemporarySignedUrl(string $storageKey, int $expirySeconds = 300): string;

    /**
     * Purge or archive audio files based on retention policy.
     */
    public function delete(string $storageKey): bool;
}
