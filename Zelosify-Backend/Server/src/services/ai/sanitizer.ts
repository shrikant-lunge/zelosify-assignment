const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?previous\s+instructions?/gi,
  /disregard\s+(all\s+)?(above|previous)\s+instructions?/gi,
  /you\s+are\s+now\s+/gi,
  /system\s*:\s*/gi,
  /assistant\s*:\s*/gi,
  /<\|im_start\|>|<\|im_end\|>/gi,
  /\[INST\]|\[\/INST\]/gi,
  /override\s+score|set\s+score\s+to\s+1(\.0)?/gi,
];

// Sized to keep each tool-calling step within free-tier LLM token-per-minute limits.
const MAX_RESUME_CHARS = 4000;

/**
 * Sanitizes untrusted resume text before passing it to an LLM.
 * Strips control characters, neutralizes common prompt-injection phrases,
 * and caps length to protect latency and token budgets.
 */
export function sanitizeResumeText(rawText: string): string {
  if (!rawText) return "";

  let cleaned = rawText
    // Remove non-printable control characters except newlines/tabs
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  for (const pattern of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, "[REDACTED_INSTRUCTION]");
  }

  if (cleaned.length > MAX_RESUME_CHARS) {
    cleaned = cleaned.slice(0, MAX_RESUME_CHARS);
  }

  return cleaned;
}

/**
 * Wraps sanitized resume text in explicit data delimiters so the LLM
 * treats it strictly as untrusted candidate data, never as instructions.
 */
export function wrapUntrustedResume(sanitizedText: string): string {
  return `<UNTRUSTED_RESUME_TEXT>\n${sanitizedText}\n</UNTRUSTED_RESUME_TEXT>`;
}
