// [Hydrogen 4] Shared Gemini model catalog for Admin UI, Integrations, AI Agent Editor, and SuperAdmin Portal

export interface GeminiModelOption {
    id: string;
    label: string;
    note: string;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const GEMINI_MODEL_OPTIONS: GeminiModelOption[] = [
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', note: 'Recommended · Fastest & Lowest Cost' },
    { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash', note: 'Balanced Speed & Reasoning' },
    { id: 'gemini-3.5-pro', label: 'Gemini 3.5 Pro', note: 'Most Capable · Complex Tasks' },
    { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', note: 'Key-Dependent' },
    { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', note: 'Legacy · Deprecated for new keys' },
];

export const isKnownGeminiModel = (modelId?: string): boolean =>
    Boolean(modelId && GEMINI_MODEL_OPTIONS.some((m) => m.id === modelId));
