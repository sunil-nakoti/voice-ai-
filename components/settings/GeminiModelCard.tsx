// [Hydrogen 4] Shared Admin UI card for selecting the active Google Gemini AI model directly
import React, { useState, useEffect } from 'react';
import { apiService } from '../../services/apiService.ts';
import { useToast } from '../../hooks/useToast.ts';
import { DEFAULT_GEMINI_MODEL, GEMINI_MODEL_OPTIONS, isKnownGeminiModel } from '../../utils/geminiModels.ts';

interface GeminiModelCardProps {
    initialModel?: string;
}

const GeminiModelCard: React.FC<GeminiModelCardProps> = ({ initialModel }) => {
    const addToast = useToast();
    const [selectedModel, setSelectedModel] = useState<string>(initialModel || DEFAULT_GEMINI_MODEL);
    const [useCustom, setUseCustom] = useState<boolean>(Boolean(initialModel && !isKnownGeminiModel(initialModel)));
    const [customModel, setCustomModel] = useState<string>(
        initialModel && !isKnownGeminiModel(initialModel) ? initialModel : ''
    );
    const [saving, setSaving] = useState<boolean>(false);

    useEffect(() => {
        if (initialModel) {
            const known = isKnownGeminiModel(initialModel);
            setSelectedModel(known ? initialModel : '__custom__');
            setUseCustom(!known);
            if (!known) setCustomModel(initialModel);
            return;
        }
        apiService.getSettings()
            .then((data: any) => {
                const active = (data?.geminiModel || '').trim() || DEFAULT_GEMINI_MODEL;
                const known = isKnownGeminiModel(active);
                setSelectedModel(known ? active : '__custom__');
                setUseCustom(!known);
                if (!known) setCustomModel(active);
            })
            .catch(() => { /* fallback cleanly to default */ });
    }, [initialModel]);

    const effectiveModel = useCustom ? customModel.trim() : selectedModel;

    const handleSaveModel = async () => {
        if (!effectiveModel) {
            addToast('Please enter a valid Gemini model ID.', 'error');
            return;
        }
        setSaving(true);
        try {
            await apiService.updateSettings({ geminiModel: effectiveModel });
            addToast(`Gemini model updated to "${effectiveModel}"!`, 'success');
        } catch (err: any) {
            addToast(err.message || 'Failed to update Gemini model.', 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="bg-white dark:bg-brand-secondary p-5 rounded-xl border border-sky-200 dark:border-sky-800/60 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="text-xl">🧠</span>
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">Google Gemini AI Model (Admin Control)</h4>
                        <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                            {effectiveModel || DEFAULT_GEMINI_MODEL}
                        </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Select which Gemini model powers AI Agent refinement, personality tuning, campaign strategy, playbook generation, compliance auditing, and chatbot assistance.
                    </p>
                </div>
                <button
                    type="button"
                    id="save-gemini-model-btn"
                    onClick={handleSaveModel}
                    disabled={saving}
                    className="flex-shrink-0 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-lg shadow transition-colors disabled:opacity-50"
                >
                    {saving ? 'Saving...' : 'Save Gemini Model'}
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div>
                    <label htmlFor="admin-gemini-model-select" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Active Gemini Model
                    </label>
                    <select
                        id="admin-gemini-model-select"
                        value={useCustom ? '__custom__' : selectedModel}
                        onChange={(e) => {
                            const val = e.target.value;
                            if (val === '__custom__') {
                                setUseCustom(true);
                                if (!customModel) setCustomModel(DEFAULT_GEMINI_MODEL);
                            } else {
                                setUseCustom(false);
                                setSelectedModel(val);
                            }
                        }}
                        className="w-full text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white"
                    >
                        {GEMINI_MODEL_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                                {opt.label} ({opt.id}) — {opt.note}
                            </option>
                        ))}
                        <option value="__custom__">Custom Gemini Model ID...</option>
                    </select>
                </div>

                {useCustom && (
                    <div>
                        <label htmlFor="admin-gemini-model-custom" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Custom Model ID (exact Google Gemini model string)
                        </label>
                        <input
                            id="admin-gemini-model-custom"
                            type="text"
                            value={customModel}
                            onChange={(e) => setCustomModel(e.target.value)}
                            placeholder="e.g. gemini-3.5-flash-lite"
                            className="w-full text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white font-mono"
                        />
                    </div>
                )}
            </div>
        </div>
    );
};

export default GeminiModelCard;
