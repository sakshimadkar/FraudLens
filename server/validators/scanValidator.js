const validateScanRequest = (req, res, next) => {
    if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ message: 'Invalid request body. JSON payload is required.' });
    }

    const { content, type } = req.body;

    // Validate content exists and is a string
    if (content === undefined || content === null) {
        return res.status(400).json({ message: 'Scan content is required.' });
    }

    if (typeof content !== 'string') {
        return res.status(400).json({ message: 'Scan content must be a text string.' });
    }

    const trimmedContent = content.trim();

    if (trimmedContent.length === 0) {
        return res.status(400).json({ message: 'Scan content cannot be empty.' });
    }

    const MAX_CONTENT_LENGTH = 20000;
    if (trimmedContent.length > MAX_CONTENT_LENGTH) {
        return res.status(400).json({
            message: `Scan content exceeds maximum allowed length of ${MAX_CONTENT_LENGTH.toLocaleString()} characters.`
        });
    }

    // Validate type if provided
    const validTypes = ['message', 'url'];
    const resolvedType = type !== undefined && type !== null ? type : 'message';

    if (typeof resolvedType !== 'string' || !validTypes.includes(resolvedType)) {
        return res.status(400).json({
            message: `Invalid scan type. Supported types are: ${validTypes.join(', ')}.`
        });
    }

    // Pass trimmed content and validated type downstream
    req.body.content = trimmedContent;
    req.body.type = resolvedType;

    next();
};

module.exports = {
    validateScanRequest
};
