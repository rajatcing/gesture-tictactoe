/**
 * Gesture Recognition Module - Improved Version
 * Better detection for Victory (V) and OK signs
 */

// MediaPipe Hand Landmark indices
const LANDMARKS = {
    WRIST: 0,
    THUMB_CMC: 1,
    THUMB_MCP: 2,
    THUMB_IP: 3,
    THUMB_TIP: 4,
    INDEX_MCP: 5,
    INDEX_PIP: 6,
    INDEX_DIP: 7,
    INDEX_TIP: 8,
    MIDDLE_MCP: 9,
    MIDDLE_PIP: 10,
    MIDDLE_DIP: 11,
    MIDDLE_TIP: 12,
    RING_MCP: 13,
    RING_PIP: 14,
    RING_DIP: 15,
    RING_TIP: 16,
    PINKY_MCP: 17,
    PINKY_PIP: 18,
    PINKY_DIP: 19,
    PINKY_TIP: 20
};

/**
 * Calculate 2D distance between two landmark points
 */
function distance(p1, p2) {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Get average Z depth of hand (closer to camera = smaller/more negative Z)
 */
function getHandDepth(landmarks) {
    let totalZ = 0;
    for (const point of landmarks) {
        totalZ += point.z || 0;
    }
    return totalZ / landmarks.length;
}

/**
 * Check if a finger is curled (bent) by comparing tip-to-palm vs mcp-to-palm distance
 * A curled finger has its tip closer to the palm than the MCP
 */
function isFingerCurled(landmarks, fingerTip, fingerMCP) {
    const tip = landmarks[fingerTip];
    const wrist = landmarks[LANDMARKS.WRIST];

    // Get the PIP joint (which is 2 indices before tip in LANDMARKS)
    // Tip = x, Dip = x-1, Pip = x-2, Mcp = x-3
    const pipIdx = fingerTip - 2;
    const pip = landmarks[pipIdx];

    const tipToWrist = distance(tip, wrist);
    const pipToWrist = distance(pip, wrist);

    // Finger is curled if the tip is closer to the wrist than the PIP joint is
    return tipToWrist < pipToWrist;
}

/**
 * Check if a finger is straight/extended using angle-based detection
 */
function isFingerStraight(landmarks, tipIdx, dipIdx, pipIdx, mcpIdx) {
    const tip = landmarks[tipIdx];
    const dip = landmarks[dipIdx];
    const pip = landmarks[pipIdx];
    const mcp = landmarks[mcpIdx];

    // Calculate vectors
    const v1 = { x: tip.x - dip.x, y: tip.y - dip.y };
    const v2 = { x: dip.x - pip.x, y: dip.y - pip.y };
    const v3 = { x: pip.x - mcp.x, y: pip.y - mcp.y };

    // A straight finger has vectors roughly aligned (dot product positive and large)
    const dot1 = v1.x * v2.x + v1.y * v2.y;
    const dot2 = v2.x * v3.x + v2.y * v3.y;

    const mag1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y);
    const mag2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y);
    const mag3 = Math.sqrt(v3.x * v3.x + v3.y * v3.y);

    // Normalized dot products (cosine of angle)
    const cos1 = mag1 > 0 && mag2 > 0 ? dot1 / (mag1 * mag2) : 0;
    const cos2 = mag2 > 0 && mag3 > 0 ? dot2 / (mag2 * mag3) : 0;

    // Finger is straight if angles are reasonably small
    // 0.8 is approx 36 degrees, 0.7 is approx 45 degrees
    return cos1 > 0.7 && cos2 > 0.7;
}

/**
 * Get detailed finger states using multiple detection methods
 */
function getFingerStates(landmarks) {
    const wrist = landmarks[LANDMARKS.WRIST];

    // Index finger
    const indexStraight = isFingerStraight(landmarks,
        LANDMARKS.INDEX_TIP, LANDMARKS.INDEX_DIP, LANDMARKS.INDEX_PIP, LANDMARKS.INDEX_MCP);
    const indexCurled = isFingerCurled(landmarks, LANDMARKS.INDEX_TIP, LANDMARKS.INDEX_MCP);

    // Middle finger
    const middleStraight = isFingerStraight(landmarks,
        LANDMARKS.MIDDLE_TIP, LANDMARKS.MIDDLE_DIP, LANDMARKS.MIDDLE_PIP, LANDMARKS.MIDDLE_MCP);
    const middleCurled = isFingerCurled(landmarks, LANDMARKS.MIDDLE_TIP, LANDMARKS.MIDDLE_MCP);

    // Ring finger
    const ringCurled = isFingerCurled(landmarks, LANDMARKS.RING_TIP, LANDMARKS.RING_MCP);

    // Pinky finger
    const pinkyCurled = isFingerCurled(landmarks, LANDMARKS.PINKY_TIP, LANDMARKS.PINKY_MCP);

    return {
        index: indexStraight && !indexCurled,
        middle: middleStraight && !middleCurled,
        ring: !ringCurled, // true if extended
        pinky: !pinkyCurled, // true if extended
        indexCurled,
        middleCurled,
        ringCurled,
        pinkyCurled
    };
}

/**
 * Detect VICTORY (V) gesture for marking X - IMPROVED
 * Index and middle fingers extended and spread apart, ring and pinky curled
 */
function isVictorySign(landmarks) {
    const indexTip = landmarks[LANDMARKS.INDEX_TIP];
    const middleTip = landmarks[LANDMARKS.MIDDLE_TIP];
    const wrist = landmarks[LANDMARKS.WRIST];

    // Check if index and middle fingers are straight - STRICTER
    const indexStraight = isFingerStraight(landmarks, LANDMARKS.INDEX_TIP, LANDMARKS.INDEX_DIP, LANDMARKS.INDEX_PIP, LANDMARKS.INDEX_MCP);
    const middleStraight = isFingerStraight(landmarks, LANDMARKS.MIDDLE_TIP, LANDMARKS.MIDDLE_DIP, LANDMARKS.MIDDLE_PIP, LANDMARKS.MIDDLE_MCP);

    // Ring and pinky should be curled (Strict check: BOTH must be curled)
    const ringCurled = isFingerCurled(landmarks, LANDMARKS.RING_TIP, LANDMARKS.RING_MCP);
    const pinkyCurled = isFingerCurled(landmarks, LANDMARKS.PINKY_TIP, LANDMARKS.PINKY_MCP);

    // Check spread between index and middle (V shape)
    const spread = distance(indexTip, middleTip);
    const hasSpread = spread > 0.04; // Increased from 0.03

    // Thumb check: In a classic V sign, the thumb crosses over the folded ring finger
    // or at least isn't extended straight up parallel to index/middle
    // We'll check that the thumb tip is not 'too high' (close to index tip in Y)
    // or that it's somewhat close to the ring/middle MCPs (tucked)
    // For simplicity: Just check the thumb isn't interfering with the V shape
    const thumbTip = landmarks[LANDMARKS.THUMB_TIP];
    const thumbNotUp = thumbTip.y > indexTip.y; // Thumb tip below index tip

    // Combined check
    return indexStraight && middleStraight && hasSpread && ringCurled && pinkyCurled && thumbNotUp;
}

/**
 * Analyze why Victory sign might not be detected - for feedback
 */
function analyzeVictorySign(landmarks) {
    const issues = [];
    const indexStraight = isFingerStraight(landmarks,
        LANDMARKS.INDEX_TIP, LANDMARKS.INDEX_DIP, LANDMARKS.INDEX_PIP, LANDMARKS.INDEX_MCP);
    const middleStraight = isFingerStraight(landmarks,
        LANDMARKS.MIDDLE_TIP, LANDMARKS.MIDDLE_DIP, LANDMARKS.MIDDLE_PIP, LANDMARKS.MIDDLE_MCP);
    const ringCurled = isFingerCurled(landmarks, LANDMARKS.RING_TIP, LANDMARKS.RING_MCP);
    const pinkyCurled = isFingerCurled(landmarks, LANDMARKS.PINKY_TIP, LANDMARKS.PINKY_MCP);

    const indexTip = landmarks[LANDMARKS.INDEX_TIP];
    const middleTip = landmarks[LANDMARKS.MIDDLE_TIP];
    const spread = distance(indexTip, middleTip);

    if (!indexStraight) {
        issues.push('Straighten index finger');
    }
    if (!middleStraight) {
        issues.push('Straighten middle finger');
    }
    if (!ringCurled) {
        issues.push('Curl ring finger');
    }
    if (!pinkyCurled) {
        issues.push('Curl pinky finger');
    }
    if (spread < 0.02) {
        issues.push('Spread index and middle fingers apart');
    }

    return issues;
}

/**
 * Detect OK SIGN gesture for marking O
 * Thumb and index tips forming a circle, other fingers extended
 */
function isOkSign(landmarks) {
    const thumbTip = landmarks[LANDMARKS.THUMB_TIP];
    const indexTip = landmarks[LANDMARKS.INDEX_TIP];
    const middleTip = landmarks[LANDMARKS.MIDDLE_TIP];
    const ringTip = landmarks[LANDMARKS.RING_TIP];
    const pinkyTip = landmarks[LANDMARKS.PINKY_TIP];
    const wrist = landmarks[LANDMARKS.WRIST];

    // Thumb and index tips should be close (forming the circle)
    // Thumb and index tips should be close (forming the circle) - Stricter threshold
    const thumbIndexDist = distance(thumbTip, indexTip);
    const circleFormed = thumbIndexDist < 0.08; // Even stricter (was 0.1)

    // Other fingers should be extended - check by distance from wrist
    // INCREASED requirements to avoid "claw" shapes being OK
    const middleExtended = distance(middleTip, wrist) > 0.15;
    const ringExtended = distance(ringTip, wrist) > 0.13;
    const pinkyExtended = distance(pinkyTip, wrist) > 0.13;

    // At least 2 other fingers must be CLEARLY extended
    const fingersExtendedCount = [middleExtended, ringExtended, pinkyExtended].filter(v => v).length;
    const stableExtension = fingersExtendedCount >= 2;

    return circleFormed && stableExtension;
}

/**
 * Analyze why OK sign might not be detected - for feedback
 */
function analyzeOkSign(landmarks) {
    const issues = [];
    const thumbTip = landmarks[LANDMARKS.THUMB_TIP];
    const indexTip = landmarks[LANDMARKS.INDEX_TIP];
    const middleTip = landmarks[LANDMARKS.MIDDLE_TIP];
    const ringTip = landmarks[LANDMARKS.RING_TIP];
    const pinkyTip = landmarks[LANDMARKS.PINKY_TIP];

    const thumbIndexDist = distance(thumbTip, indexTip);
    const middleStraight = isFingerStraight(landmarks,
        LANDMARKS.MIDDLE_TIP, LANDMARKS.MIDDLE_DIP, LANDMARKS.MIDDLE_PIP, LANDMARKS.MIDDLE_MCP);
    const ringExtended = !isFingerCurled(landmarks, LANDMARKS.RING_TIP, LANDMARKS.RING_MCP);
    const pinkyExtended = !isFingerCurled(landmarks, LANDMARKS.PINKY_TIP, LANDMARKS.PINKY_MCP);

    if (thumbIndexDist >= 0.12) {
        issues.push('Bring thumb and index tips closer together');
    }
    const extendedCount = [middleStraight, ringExtended, pinkyExtended].filter(v => v).length;
    if (extendedCount < 2) {
        issues.push('Extend middle, ring, and pinky fingers more');
    }

    return issues;
}

/**
 * Detect THUMBS UP gesture for confirming selection
 */
function isThumbsUp(landmarks) {
    const thumbTip = landmarks[LANDMARKS.THUMB_TIP];
    const thumbMCP = landmarks[LANDMARKS.THUMB_MCP];
    const wrist = landmarks[LANDMARKS.WRIST];

    // Thumb should be pointing upward (tip higher than MCP)
    // Relaxed threshold: just needs to be higher (smaller Y)
    const thumbPointingUp = thumbTip.y < thumbMCP.y - 0.02;

    // Thumb should be extended away from wrist
    const thumbExtended = distance(thumbTip, wrist) > 0.1;

    // Check if other fingers are curled
    // For thumbs up, the fingers are curled into palm.
    // We already have a robust isFingerCurled, but let's be slightly more lenient on the count
    const indexCurled = isFingerCurled(landmarks, LANDMARKS.INDEX_TIP, LANDMARKS.INDEX_MCP);
    const middleCurled = isFingerCurled(landmarks, LANDMARKS.MIDDLE_TIP, LANDMARKS.MIDDLE_MCP);
    const ringCurled = isFingerCurled(landmarks, LANDMARKS.RING_TIP, LANDMARKS.RING_MCP);
    const pinkyCurled = isFingerCurled(landmarks, LANDMARKS.PINKY_TIP, LANDMARKS.PINKY_MCP);

    const curledCount = [indexCurled, middleCurled, ringCurled, pinkyCurled].filter(v => v).length;

    // Allow if at least 3 fingers are curled (index might be loose)
    // Or if 2 are curled but they are middle/ring/pinky
    const mostFingersCurled = curledCount >= 3;

    return thumbPointingUp && thumbExtended && mostFingersCurled;
}

/**
 * Detect PINCH gesture (thumb + index finger tips close together)
 */
function isPinching(landmarks) {
    const thumbTip = landmarks[LANDMARKS.THUMB_TIP];
    const indexTip = landmarks[LANDMARKS.INDEX_TIP];
    const dist = distance(thumbTip, indexTip);
    return dist < 0.08;
}

/**
 * Get the center position of a hand (palm center)
 */
function getHandCenter(landmarks) {
    const wrist = landmarks[LANDMARKS.WRIST];
    const middleMCP = landmarks[LANDMARKS.MIDDLE_MCP];
    return {
        x: (wrist.x + middleMCP.x) / 2,
        y: (wrist.y + middleMCP.y) / 2
    };
}

/**
 * Get the index finger tip position (for pointing/hovering)
 */
function getPointerPosition(landmarks) {
    return {
        x: landmarks[LANDMARKS.INDEX_TIP].x,
        y: landmarks[LANDMARKS.INDEX_TIP].y
    };
}

/**
 * Detect gesture with optional filtering for specific gesture
 * @param landmarks - hand landmarks
 * @param allowedGestures - array of allowed gestures, or null for all
 */
function detectGesture(landmarks, allowedGestures = null) {
    if (!landmarks || landmarks.length < 21) {
        return 'none';
    }

    // Check gestures in order of specificity
    const checks = [
        { name: 'thumbsup', fn: isThumbsUp },
        { name: 'ok', fn: isOkSign },
        { name: 'victory', fn: isVictorySign },
        { name: 'pinch', fn: isPinching }
    ];

    for (const check of checks) {
        if (allowedGestures === null || allowedGestures.includes(check.name)) {
            if (check.fn(landmarks)) {
                return check.name;
            }
        }
    }

    return 'none';
}

/**
 * Get feedback about what's wrong with current hand position for a target gesture
 */
function getGestureFeedback(landmarks, targetGesture) {
    if (!landmarks || landmarks.length < 21) {
        return ['Hand not detected'];
    }

    if (targetGesture === 'victory') {
        return analyzeVictorySign(landmarks);
    } else if (targetGesture === 'ok') {
        return analyzeOkSign(landmarks);
    }

    return [];
}

// Export functions for use in other modules
window.GestureRecognition = {
    detectGesture,
    isPinching,
    isVictorySign,
    isOkSign,
    isThumbsUp,
    getHandCenter,
    getPointerPosition,
    getFingerStates,
    getHandDepth,
    getGestureFeedback,
    LANDMARKS
};
