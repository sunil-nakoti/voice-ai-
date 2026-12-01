
import React, { useState, useRef } from 'react';
import { Icon } from '../Icon';
import { GoldenScript } from '../../types';

interface GoldenScriptImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onImport: (scripts: Partial<GoldenScript>[]) => void;
}

const GoldenScriptImportModal: React.FC<GoldenScriptImportModalProps> = ({ isOpen, onClose, onImport }) => {
    const [jsonContent, setJsonContent] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isDragActive, setIsDragActive] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    if (!isOpen) return null;

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            readFile(file);
        }
    };

    const handleDrag = (e: React.DragEvent<HTMLDivElement>) => { e.preventDefault(); e.stopPropagation(); setIsDragActive(e.type === "dragenter" || e.type === "dragover"); };
    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => { e.preventDefault(); e.stopPropagation(); setIsDragActive(false); if (e.dataTransfer.files?.[0]) readFile(e.dataTransfer.files?.[0]); };

    const readFile = (file: File) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            setJsonContent(event.target?.result as string);
            setError(null);
        };
        reader.readAsText(file);
    };

    const handleImport = () => {
        try {
            const parsed = JSON.parse(jsonContent);
            const scripts = Array.isArray(parsed) ? parsed : [parsed];
            
            // Basic validation
            const validScripts = scripts.filter(s => s.playbookName && s.persona);
            
            if (validScripts.length === 0) {
                setError('No valid scripts found. Ensure each script has at least a "playbookName" and "persona".');
                return;
            }

            onImport(validScripts);
            onClose();
            setJsonContent('');
            setError(null);
        } catch (e) {
            setError('Invalid JSON format. Please check your input.');
        }
    };

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-700 flex flex-col">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-3">
                        <Icon name="upload" className="h-6 w-6 text-brand-accent" />
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Import Golden Scripts</h2>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    <div
                        onDragEnter={handleDrag} onDragLeave={handleDrag} onDragOver={handleDrag} onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={`flex justify-center items-center w-full px-6 py-10 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${isDragActive ? 'border-brand-accent bg-sky-50 dark:bg-brand-accent/10' : 'border-slate-300 dark:border-slate-600 hover:border-slate-400 dark:hover:border-slate-500'}`}
                    >
                        <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleFileChange} />
                        <div className="text-center">
                            <Icon name="upload" className="h-12 w-12 mx-auto text-slate-400 mb-3" />
                            <p className="text-slate-500 dark:text-slate-400">
                                <span className="font-semibold text-brand-accent">Click to upload JSON</span> or drag and drop
                            </p>
                        </div>
                    </div>

                    <div>
                        <label htmlFor="json-content" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">Or Paste JSON Here:</label>
                        <textarea
                            id="json-content"
                            rows={6}
                            value={jsonContent}
                            onChange={(e) => { setJsonContent(e.target.value); setError(null); }}
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white font-mono text-xs"
                            placeholder='[{"playbookName": "Script 1", "persona": "Empathetic", "winningTactics": ["Listening"], ...}]'
                        />
                    </div>
                    
                    {error && <div className="p-3 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 rounded-md text-sm">{error}</div>}
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-4">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Cancel
                    </button>
                    <button onClick={handleImport} disabled={!jsonContent.trim()} className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors disabled:opacity-50">
                        Import Scripts
                    </button>
                </div>
            </div>
        </div>
    );
};

export default GoldenScriptImportModal;
