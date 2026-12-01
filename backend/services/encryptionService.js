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
const ENCODING  = 'hex';
const IV_LENGTH = 16; // 128-bit IV for GCM

/**
 * Derive a 32-byte key from JWT_SECRET using SHA-256.
 * Falls back to a built-in default ONLY if JWT_SECRET is missing (dev safety net).
 */
const getDerivedKey = () => {
    const secret = process.env.JWT_SECRET || 'arc-ai-default-encryption-fallback-key';
    return crypto.createHash('sha256').update(secret).digest(); // 32 bytes
};

/**
 * Encrypt a plain-text string.
 * @param {string} plainText
 * @returns {string} "iv:authTag:encryptedData" (all hex)
 */
const encrypt = (plainText) => {
    if (!plainText) return '';

    const key = getDerivedKey();
    const iv  = crypto.randomBytes(IV_LENGTH);

    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

    let encrypted = cipher.update(plainText, 'utf8', ENCODING);
    encrypted += cipher.final(ENCODING);

    const authTag = cipher.getAuthTag().toString(ENCODING);

    return `${iv.toString(ENCODING)}:${authTag}:${encrypted}`;
};

/**
 * Decrypt an encrypted string produced by `encrypt()`.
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

    const [ivHex, authTagHex, encryptedHex] = parts;

    const key     = getDerivedKey();
    const iv      = Buffer.from(ivHex, ENCODING);
    const authTag = Buffer.from(authTagHex, ENCODING);

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedHex, ENCODING, 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
};

/**
 * Check if a string appears to be in our encrypted format.
 * @param {string} value
 * @returns {boolean}
 */
const isEncrypted = (value) => {
    if (!value) return false;
    const parts = value.split(':');
    return parts.length === 3 && parts.every(p => /^[0-9a-f]+$/i.test(p));
};

module.exports = { encrypt, decrypt, isEncrypted };
