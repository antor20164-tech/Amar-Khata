
import { GoogleGenAI, Type } from "@google/genai";

// Initialize with process.env.API_KEY directly as per guidelines
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const parseVoiceInput = async (text: string) => {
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

  // Fix: Ensure text is defined and trimmed before parsing JSON
  const jsonStr = response.text?.trim();
  if (!jsonStr) {
    throw new Error('AI returned an empty response');
  }
  return JSON.parse(jsonStr);
};

export const getCustomerSummaryAI = async (customerName: string, transactions: any[]) => {
  const history = transactions.map(t => `${t.type === 'due' ? 'বাকি' : 'জমা'}: ${t.amount} (${t.description})`).join(', ');
  
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Summarize the financial status of customer "${customerName}" based on these transactions: ${history}. 
    Write a friendly, short summary in Bangla advising the shopkeeper on what to do next.`,
    config: {
      thinkingConfig: { thinkingBudget: 0 }
    }
  });

  // Fix: Use the .text property safely with a fallback
  return response.text || "সারাংশ পাওয়া যায়নি।";
};
