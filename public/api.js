/**
 * api.js
 * Handles communication with external APIs: Google Gemini and Google Sheets (via Apps Script)
 */

// ==========================================
// CONFIGURATION
// ==========================================
// TODO: Enter your Gemini API Key here
const GEMINI_API_KEY = "AIzaSyCeV7Bqzl5ZzYU-xcV-3-qt8nFGcfZttoU";

// TODO: Enter your Google Apps Script Web App URL here
const GOOGLE_SHEETS_WEBAPP_URL = "YOUR_GOOGLE_APPS_SCRIPT_URL_HERE";
// ==========================================

class APIHandler {
    /**
     * Generates an explanation using the Google Gemini API.
     * If the API key is not set, it falls back to a smart mock generator.
     */
    static async getAIExplanation(candidateData, decisionResult, biasScore, recommendations) {
        if (GEMINI_API_KEY === "AIzaSyCeV7Bqzl5ZzYU-xcV-3-qt8nFGcfZttoU" || !GEMINI_API_KEY) {
            console.warn("Gemini API Key not set. Using Mock AI Response.");
            return this._getMockAIResponse(candidateData, decisionResult, biasScore, recommendations);
        }

        const prompt = `
        You are an expert HR Bias Analyst AI.
        Analyze the following hiring decision and provide a concise, professional explanation (max 3 sentences).
        
        Candidate Data:
        - Gender: ${candidateData.gender}
        - Education: ${candidateData.education}
        - Experience: ${candidateData.experience} years
        - Test Score: ${candidateData.score}/100
        - Location: ${candidateData.location}
        
        Company Decision: ${candidateData.decision}
        System Analysis: ${decisionResult}
        Calculated Bias Score: ${biasScore}%
        
        Explain why this decision seems correct or biased based on standard meritocracy. Include a brief actionable insight.
        Keep the tone professional, objective, and analytical. Format using basic HTML tags (<b>, <i>) for emphasis if needed, but no markdown formatting.
        `;

        try {
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{ text: prompt }]
                    }]
                })
            });

            if (!response.ok) {
                throw new Error('Failed to fetch from Gemini API');
            }

            const data = await response.json();
            return data.candidates[0].content.parts[0].text;
            
        } catch (error) {
            console.error("Gemini API Error:", error);
            return `<b>AI Error:</b> Unable to reach Gemini API. ${error.message}. Please check your API key in api.js.`;
        }
    }

    /**
     * Sends the analysis record to Google Sheets via Apps Script Web App.
     */
    static async saveToGoogleSheets(record) {
        if (GOOGLE_SHEETS_WEBAPP_URL === "YOUR_GOOGLE_APPS_SCRIPT_URL_HERE" || !GOOGLE_SHEETS_WEBAPP_URL) {
            console.warn("Google Sheets Web App URL not set. Cannot save to cloud.");
            return { success: false, message: "Google Sheets URL missing." };
        }

        try {
            // Because of CORS policies with Apps Script, 'no-cors' mode is often needed 
            // if you haven't explicitly handled CORS in the Apps Script doPost.
            // However, for JSON payloads, we use a standard POST. The Apps Script must return proper CORS headers.
            const response = await fetch(GOOGLE_SHEETS_WEBAPP_URL, {
                method: 'POST',
                // Note: If you face CORS issues, you might need to use application/x-www-form-urlencoded
                // or ensure your Apps Script returns Access-Control-Allow-Origin
                headers: {
                    'Content-Type': 'text/plain;charset=utf-8', 
                },
                body: JSON.stringify(record) // Apps script will parse this text as JSON
            });

            // We might not be able to read the response if it's an opaque response due to CORS,
            // but if the fetch didn't throw, we assume it sent.
            return { success: true };
        } catch (error) {
            console.error("Google Sheets API Error:", error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Fallback mock response generator for demonstration before API keys are added.
     */
    static _getMockAIResponse(data, result, bias, recommendations) {
        return new Promise((resolve) => {
            setTimeout(() => {
                let text = "";
                if (result.includes("Wrong")) {
                    text = `The AI notes a highly concerning anomaly. A candidate with an experience of <b>${data.experience} years</b> and a score of <b>${data.score}</b> was ${data.decision.toLowerCase()}. `;
                    if (bias > 50) {
                        text += `With a bias score of <b>${bias}%</b>, there is strong evidence suggesting that non-merit factors (such as ${data.location} location or gender) negatively influenced this outcome. Action is required to standardize hiring thresholds.`;
                    } else {
                        text += `While overall systemic bias is low, this specific decision contradicts standard performance metrics.`;
                    }
                } else {
                    text = `The AI confirms that the decision to ${data.decision.toLowerCase()} this candidate aligns with standard merit-based criteria. `;
                    if (bias > 20) {
                        text += `However, a slight bias indicator (${bias}%) was detected regarding demographic data. Continued monitoring of the pipeline is advised.`;
                    } else {
                        text += `No significant bias factors were detected. The process appears fair and consistent.`;
                    }
                }
                resolve(text);
            }, 1500); // Simulate network delay
        });
    }
}
