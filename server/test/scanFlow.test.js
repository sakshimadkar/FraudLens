const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'fraudlens-scan-test-secret';

const scanService = require('../services/groqAnalysisService');
const Scan = require('../models/Scan');
const originalAnalyzeContent = scanService.analyzeContent;
const originalCreate = Scan.create;
const receivedAnalyses = [];
const savedScans = [];

scanService.analyzeContent = async (input) => {
    receivedAnalyses.push(input);
    return {
        result: 'Suspicious',
        riskLevel: 'MEDIUM',
        riskScore: 65,
        category: 'PHISHING',
        summary: 'The extracted text contains a suspicious link.',
        analysis: 'The extracted text contains a suspicious link.',
        reasons: ['Suspicious URL'],
        signals: [],
        recommendedActions: ['Verify the sender through an official channel.'],
        fallbackUsed: false
    };
};

Scan.create = async (document) => {
    savedScans.push(document);
    return { _id: 'scan-test-id', ...document };
};

const app = express();
app.use(express.json());
app.use('/api/scan', require('../routes/scan'));

let server;
let baseUrl;

before(async () => {
    await new Promise((resolve) => {
        server = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}/api/scan`;
});

after(async () => {
    await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
    });
    scanService.analyzeContent = originalAnalyzeContent;
    Scan.create = originalCreate;
});

test('scan endpoint rejects requests without a bearer token', async () => {
    const response = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'OCR extracted text', type: 'message' })
    });

    assert.equal(response.status, 401);
    assert.equal((await response.json()).message, 'No token, authorization denied');
});

test('authenticated OCR text is analyzed and saved as a scan', async () => {
    const token = jwt.sign({ id: '507f1f77bcf86cd799439011' }, process.env.JWT_SECRET);
    const extractedText = 'Your account is locked. Verify immediately at http://suspicious.example';
    const response = await fetch(baseUrl, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ content: extractedText, type: 'message' })
    });
    const scan = await response.json();

    assert.equal(response.status, 201);
    assert.equal(receivedAnalyses.at(-1).content, extractedText);
    assert.equal(receivedAnalyses.at(-1).type, 'message');
    assert.equal(savedScans.at(-1).userId, '507f1f77bcf86cd799439011');
    assert.equal(scan.result, 'Suspicious');
    assert.equal(scan.riskLevel, 'MEDIUM');
    assert.equal(scan.fallbackUsed, false);
});
