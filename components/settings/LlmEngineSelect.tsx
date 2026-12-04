// [Hydrogen 4] Shared Voice-Stack LLM Engine selector (all Gemini options + custom Gemini input + OpenAI/Groq)
import React from 'react';
import { DEFAULT_GEMINI_MODEL, GEMINI_MODEL_OPTIONS, isKnownGeminiModel } from '../../utils/geminiModels.ts';

interface LlmEngineSelectProps {
    llmProvider?: string;
    llmModel?: string;
    onChange: (llmProvider: string, llmModel: string) => void;
    className?: string;
}

const OTHER_LLM_OPTIONS = [
    { value: 'openai:gpt-4o-mini', label: 'OpenAI — gpt-4o-mini (Fast Low-Cost)' },
    { value: 'groq:llama-3.3-70b-versatile', label: 'Groq — llama-3.3-70b-versatile (Ultra-Fast)' },
    { value: 'openai:gpt-4o', label: 'OpenAI — gpt-4o (Premium)' },
    { value: 'openai:gpt-4', label: 'OpenAI — gpt-4 (Legacy Premium)' },
];

const LlmEngineSelect: React.FC<LlmEngineSelectProps> = ({
    llmProvider = 'google',
    llmModel = DEFAULT_GEMINI_MODEL,
    onChange,
    className = 'w-full text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white',
}) => {
    const provider = llmProvider === 'inherit' ? 'google' : llmProvider;
    const model = llmModel || DEFAULT_GEMINI_MODEL;
    const isGoogle = provider === 'google';
    const isCustomGoogle = isGoogle && !isKnownGeminiModel(model);
    const selectValue = isCustomGoogle ? 'google:__custom__' : `${provider}:${model}`;

    return (
        <div className="space-y-1.5">
            <select
                value={selectValue}
                onChange={(e) => {
                    const [nextProv, ...rest] = e.target.value.split(':');
                    const nextMod = rest.join(':');
                    if (nextProv === 'google' && nextMod === '__custom__') {
                        onChange('google', isCustomGoogle ? model : 'gemini-3.5-flash-preview');
                    } else {
                        onChange(nextProv, nextMod);
                    }
                }}
                className={className}
            >
                {GEMINI_MODEL_OPTIONS.map((opt) => (
                    <option key={opt.id} value={`google:${opt.id}`}>
                        Google — {opt.id} ({opt.note})
                    </option>
                ))}
                <option value="google:__custom__">Google — Custom Gemini Model ID...</option>
                {OTHER_LLM_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                        {opt.label}
                    </option>
                ))}
            </select>

            {isCustomGoogle && (
                <input
                    type="text"
                    value={model}
                    onChange={(e) => onChange('google', e.target.value)}
                    placeholder="Enter Gemini model ID (e.g. gemini-3.5-flash-lite)"
                    className={`${className} font-mono`}
                />
            )}
        </div>
    );
};

export default LlmEngineSelect;
