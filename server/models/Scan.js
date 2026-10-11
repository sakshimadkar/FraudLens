const mongoose = require('mongoose');

const scanSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    content: { type: String, required: true },
    type: { type: String, enum: ['message', 'url'], default: 'message' },
    result: { type: String, enum: ['Safe', 'Suspicious', 'Dangerous'], required: true },
    analysis: { type: String }, // Kept for backwards compatibility
    reasons: { type: [String] },
    keywords: { type: [String] },
    recommendation: { type: String },
    phishingIndicators: { type: [String] },
    socialEngineeringTactics: { type: [String] },
    confidence: { type: Number, min: 0, max: 100 },
    riskScore: { type: Number, min: 0, max: 100 },
    fallbackUsed: { type: Boolean, default: false },
    riskLevel: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'] },
    category: {
        type: String,
        enum: [
            'JOB_SCAM',
            'PHISHING',
            'PAYMENT_SCAM',
            'OTP_KYC_SCAM',
            'INVESTMENT_SCAM',
            'IMPERSONATION',
            'FAKE_CUSTOMER_CARE',
            'UNKNOWN'
        ]
    },
    summary: { type: String },
    signals: [{
        type: {
            type: String,
            enum: [
                'PAYMENT_REQUEST',
                'URGENCY',
                'SUSPICIOUS_URL',
                'DOMAIN_MISMATCH',
                'CREDENTIAL_REQUEST',
                'IMPERSONATION',
                'UNREALISTIC_OFFER',
                'OTHER'
            ],
            default: 'OTHER'
        },
        severity: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM' },
        evidence: { type: String, default: '' },
        explanation: { type: String, default: '' },
        source: { type: String, default: 'AI_ANALYSIS' }
    }],
    recommendedActions: { type: [String], default: [] },
    needsManualVerification: { type: Boolean, default: true },
    disclaimer: { type: String },
    timestamp: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Scan', scanSchema);
