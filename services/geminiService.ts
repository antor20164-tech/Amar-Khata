
import { GoogleGenAI, Type } from "@google/genai";

/**
 * Initialize the Gemini AI client using the provided environment variable.
 * We use a factory pattern to ensure it always uses the most up-to-date key
 * and doesn't crash if process.env is briefly unavailable.
 */
const getAiClient = () => {
  const apiKey = process.env.API_KEY || '';
  if (!apiKey) {
    console.warn("Gemini API Key is missing. AI features will not function.");
  }
  return new GoogleGenAI({ apiKey });
};

export const parseVoiceInput = async (text: string) => {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Parse the following Bangla text into a financial transaction. 
    Text: "${text}"
    Rules:
    - Determine if it is 'due' (বাকি) or 'payment' (জমা).
    - Extract the amount.
    - Extract any product or description.
    - If no type is clear, default to 'due'.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: ['due', 'payment'] },
          amount: { type: Type.NUMBER },
          description: { type: Type.STRING },
        },
        required: ['type', 'amount', 'description'],
      },
    },
  });

  const jsonStr = response.text?.trim();
  if (!jsonStr) {
    throw new Error('AI returned an empty response');
  }
  return JSON.parse(jsonStr);
};

export const getCustomerSummaryAI = async (customerName: string, transactions: any[]) => {
  const ai = getAiClient();
  const history = transactions.map(t => `${t.type === 'due' ? 'বাকি' : 'জমা'}: ${t.amount} (${t.description})`).join(', ');
  
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Summarize the financial status of customer "${customerName}" based on these transactions: ${history}. 
    Write a friendly, short summary in Bangla advising the shopkeeper on what to do next.`,
    config: {
      thinkingConfig: { thinkingBudget: 0 }
    }
  });

  return response.text || "সারাংশ পাওয়া যায়নি।";
};
