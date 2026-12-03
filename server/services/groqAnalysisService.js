const Groq = require('groq-sdk');

class GroqServiceError extends Error {
    constructor(message, statusCode = 502) {
        super(message);
        this.name = 'GroqServiceError';
        this.statusCode = statusCode;
    }
}

let groqClientInstance = null;

const getGroqClient = () => {
    if (!groqClientInstance) {
        const apiKey = process.env.GROQ_API_KEY;
        if (!apiKey) {
            require('dotenv').config();
        }
        if (!process.env.GROQ_API_KEY) {
            throw new GroqServiceError('GROQ_API_KEY is not configured', 503);
        }
        groqClientInstance = new Groq({ apiKey: process.env.GROQ_API_KEY });
    }
    return groqClientInstance;
};

const VALID_RISK_LEVELS = ['LOW', 'MEDIUM', 'HIGH'];
const VALID_CATEGORIES = [
    'JOB_SCAM',
    'PHISHING',
    'PAYMENT_SCAM',
    'OTP_KYC_SCAM',
    'INVESTMENT_SCAM',
    'IMPERSONATION',
    'FAKE_CUSTOMER_CARE',
    'UNKNOWN'
];
const VALID_SIGNAL_TYPES = [
    'PAYMENT_REQUEST',
    'URGENCY',
    'SUSPICIOUS_URL',
    'DOMAIN_MISMATCH',
    'CREDENTIAL_REQUEST',
    'IMPERSONATION',
    'UNREALISTIC_OFFER',
    'OTHER'
];
const DEFAULT_DISCLAIMER = 'FraudLens provides informational risk indicators and is not legal, financial, or law-enforcement advice.';

const getFallbackAnalysis = (reason = 'AI response could not be parsed into the required format.') => {
    return {
        riskLevel: 'MEDIUM',
        riskScore: 50,
        category: 'UNKNOWN',
        summary: 'Automated AI response could not be parsed as structured JSON. Manual verification advised.',
        signals: [
            {
                type: 'OTHER',
                severity: 'MEDIUM',
                evidence: '',
                explanation: reason,
                source: 'AI_ANALYSIS'
            }
        ],
        recommendedActions: [
            'Exercise caution and verify the source directly through official channels.',
            'Do not share personal credentials, passwords, or send advance payments.'
        ],
        needsManualVerification: true,
        disclaimer: DEFAULT_DISCLAIMER,

        // Legacy compatibility fields
        result: 'Suspicious',
        analysis: 'Automated AI response could not be parsed as structured JSON. Marked suspicious for security.',
        reasons: [
            reason,
            'Automated threat indicators could not be verified. Exercise caution and verify manually.'
        ],
        keywords: [],
        phishingIndicators: [],
        socialEngineeringTactics: [],
        recommendation: 'Exercise caution and verify the source directly through official channels before proceeding.',
        confidence: 30,
        fallbackUsed: true
    };
};

const safeParseGroqResponse = (rawContent) => {
    if (!rawContent || typeof rawContent !== 'string') {
        return getFallbackAnalysis('Empty response received from the analysis engine.');
    }

    const trimmed = rawContent.trim();
    let parsed = null;

    // 1. Direct JSON parse attempt
    try {
        parsed = JSON.parse(trimmed);
    } catch {
        // 2. Attempt extracting from markdown code fences: ```json ... ``` or ``` ... ```
        const markdownFenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
        if (markdownFenceMatch && markdownFenceMatch[1]) {
            try {
                parsed = JSON.parse(markdownFenceMatch[1].trim());
            } catch {
                parsed = null;
            }
        }

        // 3. Attempt regex extraction for outermost JSON object { ... }
        if (!parsed) {
            const firstBrace = trimmed.indexOf('{');
            const lastBrace = trimmed.lastIndexOf('}');
            if (firstBrace !== -1 && lastBrace > firstBrace) {
                const jsonCandidate = trimmed.substring(firstBrace, lastBrace + 1);
                try {
                    parsed = JSON.parse(jsonCandidate);
                } catch {
                    parsed = null;
                }
            }
        }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return getFallbackAnalysis('LLM response did not contain valid structured JSON.');
    }

    // Sanitize and validate structured fields
    const clampNumber = (num, min, max, defaultVal) => {
        const parsedNum = Number(num);
        if (Number.isNaN(parsedNum)) return defaultVal;
        return Math.min(Math.max(parsedNum, min), max);
    };

    let riskLevel = typeof parsed.riskLevel === 'string' ? parsed.riskLevel.toUpperCase().trim() : '';
    if (!VALID_RISK_LEVELS.includes(riskLevel)) {
        if (parsed.result === 'Safe') riskLevel = 'LOW';
        else if (parsed.result === 'Dangerous') riskLevel = 'HIGH';
        else riskLevel = 'MEDIUM';
    }

    const category = (typeof parsed.category === 'string' && VALID_CATEGORIES.includes(parsed.category.toUpperCase().trim()))
        ? parsed.category.toUpperCase().trim()
        : 'UNKNOWN';

    const riskScore = clampNumber(
        parsed.riskScore,
        0,
        100,
        riskLevel === 'LOW' ? 10 : riskLevel === 'HIGH' ? 85 : 50
    );

    const summary = typeof parsed.summary === 'string' && parsed.summary.trim().length > 0
        ? parsed.summary.trim()
        : (typeof parsed.analysis === 'string' && parsed.analysis.trim().length > 0
            ? parsed.analysis.trim()
            : 'Analysis completed.');

    const rawSignals = Array.isArray(parsed.signals) ? parsed.signals : [];
    const signals = rawSignals.map((sig) => {
        if (!sig || typeof sig !== 'object') return null;
        const sigType = typeof sig.type === 'string' && VALID_SIGNAL_TYPES.includes(sig.type.toUpperCase().trim())
            ? sig.type.toUpperCase().trim()
            : 'OTHER';
        const severity = typeof sig.severity === 'string' && VALID_RISK_LEVELS.includes(sig.severity.toUpperCase().trim())
            ? sig.severity.toUpperCase().trim()
            : 'MEDIUM';
        const evidence = typeof sig.evidence === 'string' ? sig.evidence.trim() : '';
        const explanation = typeof sig.explanation === 'string' ? sig.explanation.trim() : '';
        return {
            type: sigType,
            severity,
            evidence,
            explanation,
            source: 'AI_ANALYSIS'
        };
    }).filter(Boolean);

    const sanitizeStringArray = (arr) => {
        if (!Array.isArray(arr)) return [];
        return arr.filter((item) => typeof item === 'string' && item.trim().length > 0).map((s) => s.trim());
    };

    let recommendedActions = sanitizeStringArray(parsed.recommendedActions);
    if (recommendedActions.length === 0 && typeof parsed.recommendation === 'string' && parsed.recommendation.trim().length > 0) {
        recommendedActions = [parsed.recommendation.trim()];
    }

    const needsManualVerification = typeof parsed.needsManualVerification === 'boolean'
        ? parsed.needsManualVerification
        : riskLevel !== 'LOW';

    const disclaimer = typeof parsed.disclaimer === 'string' && parsed.disclaimer.trim().length > 0
        ? parsed.disclaimer.trim()
        : DEFAULT_DISCLAIMER;

    // Harmonize legacy fields
    const legacyResult = riskLevel === 'LOW' ? 'Safe' : riskLevel === 'HIGH' ? 'Dangerous' : 'Suspicious';
    const legacyReasons = signals.length > 0
        ? signals.map((s) => s.explanation).filter(Boolean)
        : sanitizeStringArray(parsed.reasons);
    const legacyKeywords = signals.map((s) => s.evidence).filter(Boolean);
    const legacyPhishing = signals.filter((s) => ['SUSPICIOUS_URL', 'DOMAIN_MISMATCH', 'CREDENTIAL_REQUEST'].includes(s.type)).map((s) => s.explanation);
    const legacySocial = signals.filter((s) => ['URGENCY', 'IMPERSONATION', 'UNREALISTIC_OFFER', 'PAYMENT_REQUEST'].includes(s.type)).map((s) => s.explanation);

    return {
        // Phase 1B Structured Result
        riskLevel,
        riskScore,
        category,
        summary,
        signals,
        recommendedActions,
        needsManualVerification,
        disclaimer,

        // Legacy compatibility
        result: legacyResult,
        analysis: summary,
        reasons: legacyReasons.length > 0 ? legacyReasons : [summary],
        keywords: legacyKeywords,
        phishingIndicators: legacyPhishing,
        socialEngineeringTactics: legacySocial,
        recommendation: recommendedActions[0] || summary,
        confidence: clampNumber(parsed.confidence, 0, 100, 85),
        fallbackUsed: false
    };
};

const analyzeContent = async ({ content, type }) => {
    const prompt = `
        Analyze the following ${type}:
        "${content}"

        Assess potential scam, phishing, impersonation, or fraud risks in this content.

        GUIDELINES FOR ACCURACY AND OBJECTIVITY:
        - Do not call any person, company, or offer definitively fraudulent or criminal; describe findings objectively as risk indicators, observed anomalies, and probability levels.
        - Avoid false positives. Normal delivery updates, requested OTPs, or routine banking receipts from recognized providers are LOW risk unless they contain deceptive links, unprompted payment requests, or high-pressure threats.
        - Analyze the content and output ONLY valid JSON matching this exact schema:

        {
          "riskLevel": "LOW" | "MEDIUM" | "HIGH",
          "riskScore": <number between 0 and 100>,
          "category": "JOB_SCAM" | "PHISHING" | "PAYMENT_SCAM" | "OTP_KYC_SCAM" | "INVESTMENT_SCAM" | "IMPERSONATION" | "FAKE_CUSTOMER_CARE" | "UNKNOWN",
          "summary": "<1-2 sentence objective explanation of the assessment>",
          "signals": [
            {
              "type": "PAYMENT_REQUEST" | "URGENCY" | "SUSPICIOUS_URL" | "DOMAIN_MISMATCH" | "CREDENTIAL_REQUEST" | "IMPERSONATION" | "UNREALISTIC_OFFER" | "OTHER",
              "severity": "LOW" | "MEDIUM" | "HIGH",
              "evidence": "<exact snippet or keyword from the content>",
              "explanation": "<why this indicator was flagged>",
              "source": "AI_ANALYSIS"
            }
          ],
          "recommendedActions": [
            "<actionable protective recommendation 1>",
            "<actionable protective recommendation 2>"
          ],
          "needsManualVerification": <true or false>,
          "disclaimer": "FraudLens provides informational risk indicators and is not legal, financial, or law-enforcement advice."
        }

        Ensure the response is ONLY valid JSON.
    `;

    const primaryModel = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
    const candidateModels = [...new Set([primaryModel, 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b'])];

    let chatCompletion = null;
    let lastError = null;
    const groq = getGroqClient();

    for (const model of candidateModels) {
        try {
            chatCompletion = await groq.chat.completions.create({
                messages: [
                    {
                        role: 'system',
                        content: 'You are a cybersecurity expert analyzing potential scams. Always respond in valid JSON format.'
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                model,
                response_format: { type: 'json_object' }
            });

            if (chatCompletion?.choices?.[0]?.message?.content) {
                break;
            }
        } catch (err) {
            lastError = err;
            console.warn(`Groq model '${model}' failed: ${err.message || err}. Attempting fallback model if available...`);
        }
    }

    if (!chatCompletion?.choices?.[0]?.message?.content) {
        console.error('All Groq model attempts failed. Last error:', lastError?.message || lastError);
        throw new GroqServiceError('AI analysis service provider failed to process the request', 502);
    }

    const messageContent = chatCompletion.choices[0].message.content;
    return safeParseGroqResponse(messageContent);
};

module.exports = {
    analyzeContent,
    safeParseGroqResponse,
    getFallbackAnalysis,
    GroqServiceError
};
