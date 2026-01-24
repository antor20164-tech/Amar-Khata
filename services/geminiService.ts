import { GoogleGenAI, Type } from "@google/genai";

/**
 * Initialize the Gemini AI client using the provided environment variable.
 * Following guidelines: always use const ai = new GoogleGenAI({apiKey: process.env.API_KEY});
 */
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const parseVoiceInput = async (text: string) => {
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Parse the following Bangla text into a financial transaction for a business khata app. 
    Text: "${text}"
    Rules:
    - Determine if it is 'due' (বাকি/পাওনা/দেনা) or 'payment' (জমা/পরিশোধ).
    - Extract the precise amount (number).
    - Extract a very short product or description.
    - Output language: English for types, Bangla for descriptions.`,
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
  const history = transactions.map(t => `${t.type === 'due' ? 'বাকি' : 'জমা'}: ${t.amount} (${t.description})`).join(', ');
  
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `You are an expert accountant for a Bangladeshi shopkeeper. 
    Customer: "${customerName}". 
    History: ${history}. 
    Task: Write a very professional, concise, and helpful 2-sentence summary in standard Bangla (Shuddho). 
    Tone: Respectful. 
    Goal: Remind the customer of their status or thank them for timely payments.`,
    config: {
      thinkingConfig: { thinkingBudget: 0 }
    }
  });

  return response.text || "সারাংশ পাওয়া যায়নি।";
};