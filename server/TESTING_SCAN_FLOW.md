# FraudLens Scan Flow Verification & Testing Guide

This guide details manual test cases for the Phase 1A safe foundation of the `POST /api/scan` endpoint.

---

## Prerequisites

1. The server must be running (`npm run dev` in `server/`, default: `http://localhost:5000`).
2. An active authentication token is required. You can obtain one by logging in or registering:

```powershell
# In PowerShell:
$loginResponse = Invoke-RestMethod -Uri "http://localhost:5000/api/auth/login" -Method Post -ContentType "application/json" -Body '{"email":"your_user@example.com","password":"your_password"}'
$TOKEN = $loginResponse.token
$HEADERS = @{
    "Authorization" = "Bearer $TOKEN"
    "Content-Type"  = "application/json"
}
```

Or using `curl`:
```bash
TOKEN="<your_jwt_token_here>"
```

---

## Test Cases

### 1. Valid Text Scan (Message)
- **Goal:** Verify that standard text messages scan successfully and return status `201` with complete analysis fields.
- **PowerShell:**
```powershell
$body = @{
    content = "URGENT: Your account has been suspended. Click here immediately to verify your identity: http://secure-bank-login-update.com"
    type    = "message"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:5000/api/scan" -Method Post -Headers $HEADERS -Body $body
```
- **cURL:**
```bash
curl -X POST http://localhost:5000/api/scan \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"content": "URGENT: Your account has been suspended. Click here: http://fake.com", "type": "message"}'
```
- **Expected Result:** HTTP `201 Created`. JSON body contains `_id`, `userId`, `content`, `type`, `result`, `riskScore`, `confidence`, `reasons`, `keywords`, `phishingIndicators`, `socialEngineeringTactics`, `recommendation`, and `fallbackUsed: false`.

---

### 2. Valid URL Scan
- **Goal:** Verify that a URL scan processes correctly.
- **PowerShell:**
```powershell
$body = @{
    content = "https://free-crypto-giveaway-airdrop2026.net/claim"
    type    = "url"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:5000/api/scan" -Method Post -Headers $HEADERS -Body $body
```
- **Expected Result:** HTTP `201 Created`. Analyzed result returned with `type: "url"`.

---

### 3. Empty Content
- **Goal:** Verify validation catches empty string input.
- **PowerShell:**
```powershell
try {
    $body = '{"content": "", "type": "message"}'
    Invoke-RestMethod -Uri "http://localhost:5000/api/scan" -Method Post -Headers $HEADERS -Body $body
} catch {
    $_.Exception.Response.StatusCode.value__
    $_.ErrorDetails.Message
}
```
- **Expected Result:** HTTP `400 Bad Request` with message: `"Scan content cannot be empty."`.

---

### 4. Whitespace-Only Content
- **Goal:** Verify trimmed validation catches spaces/newlines.
- **PowerShell:**
```powershell
try {
    $body = '{"content": "    \n\t   ", "type": "message"}'
    Invoke-RestMethod -Uri "http://localhost:5000/api/scan" -Method Post -Headers $HEADERS -Body $body
} catch {
    $_.Exception.Response.StatusCode.value__
    $_.ErrorDetails.Message
}
```
- **Expected Result:** HTTP `400 Bad Request` with message: `"Scan content cannot be empty."`.

---

### 5. Oversized Content (> 20,000 characters)
- **Goal:** Verify system rejects oversized payloads.
- **PowerShell:**
```powershell
try {
    $oversized = "A" * 20005
    $body = @{ content = $oversized; type = "message" } | ConvertTo-Json
    Invoke-RestMethod -Uri "http://localhost:5000/api/scan" -Method Post -Headers $HEADERS -Body $body
} catch {
    $_.Exception.Response.StatusCode.value__
    $_.ErrorDetails.Message
}
```
- **Expected Result:** HTTP `400 Bad Request` with message: `"Scan content exceeds maximum allowed length of 20,000 characters."`.

---

### 6. Invalid Type
- **Goal:** Verify non-supported scan type is rejected.
- **PowerShell:**
```powershell
try {
    $body = '{"content": "Test content", "type": "unsupported_type"}'
    Invoke-RestMethod -Uri "http://localhost:5000/api/scan" -Method Post -Headers $HEADERS -Body $body
} catch {
    $_.Exception.Response.StatusCode.value__
    $_.ErrorDetails.Message
}
```
- **Expected Result:** HTTP `400 Bad Request` with message: `"Invalid scan type. Supported types are: message, url."`.

---

### 7. Simulated Malformed Groq Response (Safe Fallback)
- **Goal:** Verify the safe parser handles invalid JSON/plain text from the LLM without crashing or failing the scan request.
- **Testing Approach:** 
  You can run the built-in parser verification test directly in Node:
```powershell
node -e "const { safeParseGroqResponse } = require('./server/services/groqAnalysisService'); console.log(safeParseGroqResponse('I cannot provide JSON because this is plain conversational text.'));"
```
- **Expected Result:**
```json
{
  "result": "Suspicious",
  "analysis": "Automated AI response could not be parsed as structured JSON. Marked suspicious for security.",
  "reasons": [
    "LLM response did not contain valid structured JSON.",
    "Automated threat indicators could not be verified. Exercise caution and verify manually."
  ],
  "keywords": [],
  "phishingIndicators": [],
  "socialEngineeringTactics": [],
  "recommendation": "Exercise caution and verify the source directly through official channels before proceeding.",
  "riskScore": 50,
  "confidence": 30,
  "fallbackUsed": true
}
```

---

### 8. Existing Scan History Backward Compatibility
- **Goal:** Verify `GET /api/scan/history` still returns all existing records alongside new records without errors or missing fields.
- **PowerShell:**
```powershell
$history = Invoke-RestMethod -Uri "http://localhost:5000/api/scan/history" -Method Get -Headers $HEADERS
$history | Select-Object -First 3
```
- **Expected Result:** HTTP `200 OK`. Array of scans returned. Pre-existing records missing `riskLevel`, `signals`, or `fallbackUsed` still render seamlessly with backward-compatible fallbacks in ScanCard.

---

### 9. Phase 1B Structured Risk Report Verification
- **Goal:** Verify the returned scan document and frontend UI render structured fields:
  - `riskLevel`: `"LOW" | "MEDIUM" | "HIGH"`
  - `riskScore`: `0-100`
  - `category`: `"JOB_SCAM" | "PHISHING" | "PAYMENT_SCAM" | "OTP_KYC_SCAM" | "INVESTMENT_SCAM" | "IMPERSONATION" | "FAKE_CUSTOMER_CARE" | "UNKNOWN"`
  - `summary`: String
  - `signals`: Array of `{ type, severity, evidence, explanation, source }`
  - `recommendedActions`: Array of Strings
  - `needsManualVerification`: Boolean
  - `disclaimer`: String
- **Node Test:**
```powershell
node -e "require('dotenv').config({ path: './server/.env' }); const { analyzeContent } = require('./server/services/groqAnalysisService'); analyzeContent({ content: 'URGENT: Your bank account will be closed unless you verify your PIN here: http://fake-bank-auth.xyz', type: 'message' }).then(res => console.log('Structured Result:', JSON.stringify(res, null, 2)));"
```

