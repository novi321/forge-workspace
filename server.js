// ---------- 7 TEXT AI PROVIDERS (all Gemini, using gemini-3.8-flash) ----------
const TEXT_PROVIDERS = [
  { name: "gemini_1", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_1, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_2", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_2, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_3", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_3, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_4", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_4, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_5", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_5, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_6", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_6, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_7", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_7, model: "gemini-3.8-flash", openaiFormat: false },
];