/**
 * AI requests must go through a server-side endpoint.
 * A Gemini API key embedded in a browser bundle is public to every visitor.
 * This app does not currently contain a protected AI backend, so AI actions
 * are intentionally disabled instead of exposing a secret in client code.
 */
const aiUnavailable = () => {
  throw new Error('AI_SERVER_NOT_CONFIGURED');
};

export const parseVoiceInput = async (_text: string) => aiUnavailable();

export const getCustomerSummaryAI = async (_customerName: string, _transactions: unknown[]) => aiUnavailable();
