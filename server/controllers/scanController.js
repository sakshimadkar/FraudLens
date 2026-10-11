const Scan = require('../models/Scan');
const { analyzeContent, GroqServiceError } = require('../services/groqAnalysisService');

exports.performScan = async (req, res) => {
    try {
        const { content, type } = req.body;
        const userId = req.user.id;

        const aiResponse = await analyzeContent({ content, type });

        const scan = await Scan.create({
            userId,
            content,
            type,
            result: aiResponse.result,
            analysis: aiResponse.analysis || '',
            reasons: aiResponse.reasons || [],
            keywords: aiResponse.keywords || [],
            phishingIndicators: aiResponse.phishingIndicators || [],
            socialEngineeringTactics: aiResponse.socialEngineeringTactics || [],
            recommendation: aiResponse.recommendation || '',
            riskScore: aiResponse.riskScore ?? 0,
            confidence: aiResponse.confidence ?? 0,
            fallbackUsed: Boolean(aiResponse.fallbackUsed),
            // Phase 1B Structured fields
            riskLevel: aiResponse.riskLevel,
            category: aiResponse.category,
            summary: aiResponse.summary,
            signals: aiResponse.signals || [],
            recommendedActions: aiResponse.recommendedActions || [],
            needsManualVerification: aiResponse.needsManualVerification ?? true,
            disclaimer: aiResponse.disclaimer
        });

        res.status(201).json(scan);
    } catch (err) {
        console.error('Scan Error:', err.message || err);
        if (err instanceof GroqServiceError || err.name === 'GroqServiceError') {
            return res.status(err.statusCode || 502).json({
                message: 'AI scam analysis service is temporarily unavailable'
            });
        }
        res.status(500).json({ message: 'Scam analysis failed' });
    }
};

exports.getHistory = async (req, res) => {
    try {
        const history = await Scan.find({ userId: req.user.id }).sort({ timestamp: -1 });
        res.json(history);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.deleteScan = async (req, res) => {
    try {
        const scan = await Scan.findById(req.params.id);
        if (!scan || scan.userId.toString() !== req.user.id) {
            return res.status(404).json({ message: 'Scan not found' });
        }
        await scan.deleteOne();
        res.json({ message: 'Scan deleted' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
