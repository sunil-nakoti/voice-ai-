/**
 * Encryption Service — AES-256-GCM
 * 
 * Used to encrypt/decrypt sensitive API keys before storing in MongoDB.
 * The encryption key is derived from JWT_SECRET so it never lives in the database.
 * 
 * Format of stored cipher: hex(iv):hex(authTag):hex(encryptedData)
 */

const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const ENCODING = 'hex';
const IV_LENGTH = 16; // 128-bit IV for GCM

/**
 * Derive a 32-byte primary key from ENCRYPTION_KEY (or fallback JWT_SECRET).
 */
const getLegacyDerivedKey = () => {
    const secret = process.env.JWT_SECRET || 'arc-ai-default-encryption-fallback-key';
    return crypto.createHash('sha256').update(secret).digest();
};

const getDerivedKey = () => {
    const rawKey = process.env.ENCRYPTION_KEY;
    if (rawKey && /^[0-9a-f]{64}$/i.test(rawKey.trim())) {
        return Buffer.from(rawKey.trim(), 'hex');
    }
    if (rawKey && rawKey.trim()) {
        return crypto.createHash('sha256').update(rawKey.trim()).digest();
    }
    return getLegacyDerivedKey();
};

const FIELD_PREFIX = 'enc:v1:';

/**
 * Encrypt a plain-text string (API keys/secrets).
 * @param {string} plainText
 * @returns {string} "iv:authTag:encryptedData" (all hex)
 */
const encrypt = (plainText) => {
    if (!plainText) return '';

    const key = getDerivedKey();
    const iv = crypto.randomBytes(IV_LENGTH);

    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

    let encrypted = cipher.update(plainText, 'utf8', ENCODING);
    encrypted += cipher.final(ENCODING);

    const authTag = cipher.getAuthTag().toString(ENCODING);

    return `${iv.toString(ENCODING)}:${authTag}:${encrypted}`;
};

const decryptWithKey = (parts, key) => {
    const [ivHex, authTagHex, encryptedHex] = parts;
    const iv = Buffer.from(ivHex, ENCODING);
    const authTag = Buffer.from(authTagHex, ENCODING);

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedHex, ENCODING, 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
};

/**
 * Decrypt an encrypted string produced by `encrypt()`.
 * Supports seamless legacy decryption if ENCRYPTION_KEY was added after JWT_SECRET encryption.
 * @param {string} cipherText  "iv:authTag:encryptedData"
 * @returns {string} original plain text
 */
const decrypt = (cipherText) => {
    if (!cipherText) return '';

    const parts = cipherText.split(':');
    if (parts.length !== 3) {
        // Not in our encrypted format — return as-is (legacy plain-text value)
        return cipherText;
    }

    const primaryKey = getDerivedKey();
    try {
        return decryptWithKey(parts, primaryKey);
    } catch (primaryErr) {
        const legacyKey = getLegacyDerivedKey();
        if (!primaryKey.equals(legacyKey)) {
            return decryptWithKey(parts, legacyKey);
        }
        throw primaryErr;
    }
};

/**
 * Idempotent field-level text encryption ("enc:v1:iv:authTag:cipher") for SMS, transcripts, notes, PII.
 */
const encryptField = (plainText) => {
    if (plainText === null || plainText === undefined || plainText === '') return plainText;
    const str = String(plainText);
    if (str.startsWith(FIELD_PREFIX)) return str;
    return `${FIELD_PREFIX}${encrypt(str)}`;
};

/**
 * Field-level text decryption (transparently passes legacy plaintext through).
 */
const decryptField = (value) => {
    if (value === null || value === undefined || typeof value !== 'string') return value;
    if (!value.startsWith(FIELD_PREFIX)) return value;
    try {
        return decrypt(value.slice(FIELD_PREFIX.length));
    } catch {
        return '[Encrypted text unavailable]';
    }
};

/**
 * Deterministic HMAC-SHA256 blind index for searching encrypted identifiers.
 */
const blindIndex = (value) => {
    if (!value) return null;
    return crypto.createHmac('sha256', getDerivedKey()).update(String(value).trim().toLowerCase()).digest('hex');
};

/**
 * Check if a string appears to be in our encrypted format.
 * @param {string} value
 * @returns {boolean}
 */
const isEncrypted = (value) => {
    if (!value) return false;
    const raw = String(value).startsWith(FIELD_PREFIX) ? String(value).slice(FIELD_PREFIX.length) : String(value);
    const parts = raw.split(':');
    return parts.length === 3 && parts.every(p => /^[0-9a-f]+$/i.test(p));
};

module.exports = { encrypt, decrypt, encryptField, decryptField, blindIndex, isEncrypted };
