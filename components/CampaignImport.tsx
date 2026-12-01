// FIX: Created CampaignImport component.
import React, { useState, useCallback, useRef } from 'react';
import { Debtor, CsvHeaderMapping, DebtorStatus } from '../types.ts';
import { mapCsvHeaders } from '../services/geminiService.ts';
import MappingConfirmationModal from './MappingConfirmationModal.tsx';
import { Icon } from './Icon.tsx';
import Tooltip from './Tooltip.tsx';
import { apiService } from '../services/apiService.ts';
import { useToast } from '../hooks/useToast';
import ExternalApiImport from './ExternalApiImport.tsx';

const REQUIRED_DB_FIELDS = [
    'fullname', 'accountnumber', 'creditorName', 'currentbalance',
    'phone1', 'phone2', 'phone3', 'email', 'address', 'city', 'state', 'zip',
];

const generateUniqueId = () => `debtor_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

// Simplified StagedFile to only hold the file object.
interface StagedFile {
    file: File;
}

interface CampaignImportProps {
    onImportSuccess: () => void;
}

const CampaignImport: React.FC<CampaignImportProps> = ({ onImportSuccess }) => {
    const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);
    const [portfolioName, setPortfolioName] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
    const [suggestedMapping, setSuggestedMapping] = useState<CsvHeaderMapping>({});

    const [isDragActive, setIsDragActive] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const addToast = useToast();

    const parseCsv = (fileContent: string): { headers: string[], data: string[][] } => {
        const rows = fileContent.split('\n').filter(row => row.trim() !== '');
        if (rows.length < 1) return { headers: [], data: [] };
        const headers = rows[0].replace(/\r$/, '').split(',').map(h => h.trim());
        const data = rows.slice(1).map(row => row.replace(/\r$/, '').split(',').map(cell => cell.trim()));
        return { headers, data };
    };

    const handleFilesAdded = (files: FileList | null) => {
        if (!files) return;
        const newFiles: StagedFile[] = Array.from(files)
            .filter(file => file.type.includes('csv') && !stagedFiles.some(sf => sf.file.name === file.name))
            .map(file => ({
                file,
            }));

        if (newFiles.length > 0) {
            setStagedFiles(prev => [...prev, ...newFiles]);
        }

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleRemoveFile = (fileName: string) => {
        setStagedFiles(prev => prev.filter(sf => sf.file.name !== fileName));
    };

    const handleStartImport = async () => {
        if (stagedFiles.length === 0) {
            addToast('Please select at least one CSV file to import.', 'info');
            return;
        }
        if (!portfolioName.trim()) {
            addToast('Please provide a portfolio name for the import.', 'warning');
            return;
        }

        setIsProcessing(true);
        const firstFile = stagedFiles[0].file;

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const text = e.target?.result as string;
                const { headers, data } = parseCsv(text);
                if (headers.length === 0 || data.length === 0) throw new Error("The first CSV file appears to be empty or invalid.");

                setCsvHeaders(headers);

                const mapping = await mapCsvHeaders(headers, REQUIRED_DB_FIELDS);
                setSuggestedMapping(mapping);
                setIsModalOpen(true);
            } catch (err: any) {
                addToast(`Error processing file: ${err.message}`, 'error');
                setIsProcessing(false);
            }
        };
        reader.onerror = () => {
            addToast(`Error reading file ${firstFile.name}.`, 'error');
            setIsProcessing(false);
        };
        reader.readAsText(firstFile);
    };

    const handleConfirmMapping = async (finalMapping: CsvHeaderMapping) => {
        setIsModalOpen(false); // Close modal, but keep processing state

        try {
            const allDebtors: Partial<Debtor>[] = [];

            // Read all file contents in parallel
            const fileContents = await Promise.all(
                stagedFiles.map(sf => sf.file.text())
            );

            // Process each file's content using the confirmed mapping
            for (const content of fileContents) {
                const { headers: fileHeaders, data: fileData } = parseCsv(content);

                const debtorsFromFile: Partial<Debtor>[] = fileData.map(row => {
                    const debtorData: Partial<Debtor> = {};
                    fileHeaders.forEach((header, index) => {
                        const dbField = finalMapping[header]; // Use the single mapping for all files
                        if (dbField && dbField !== 'null' && row[index] !== undefined) {
                            (debtorData as any)[dbField] = row[index];
                        }
                    });

                    if (Object.keys(debtorData).length === 0) return null;

                    const channels: ('SMS' | 'Call' | 'Email')[] = ['SMS', 'Call', 'Email'];
                    // FIX: Explicitly type the returned object as Partial<Debtor> to widen its type.
                    // This resolves the type predicate error in the subsequent .filter() call by ensuring
                    // the type being asserted ('Debtor') is assignable to the parameter's type ('Partial<Debtor> | null').
                    const newDebtorObject: Partial<Debtor> = {
                        id: generateUniqueId(),
                        ...debtorData,
                        currentbalance: parseFloat(String(debtorData.currentbalance || '0').replace(/[^0-9.-]+/g, "")) || 0,
                        status: 'Not Verified' as DebtorStatus,
                        callHistory: [],
                        dqiScore: Math.floor(Math.random() * 100) + 1,
                        contactOutlook: {
                            heatmap: Array.from({ length: 7 }, () => Array.from({ length: 3 }, () => Math.random())),
                            optimalChannel: channels[Math.floor(Math.random() * channels.length)],
                        },
                    };
                    return newDebtorObject;
                }).filter((d): d is Debtor => d !== null && !!d.fullname && !!d.accountnumber);

                allDebtors.push(...debtorsFromFile);
            }

            if (allDebtors.length === 0) {
                throw new Error("No valid debtor accounts could be parsed from the selected files.");
            }

            // Single API call with all debtors
            await apiService.importPortfolio(portfolioName, allDebtors);

            addToast(`Successfully imported ${allDebtors.length} accounts into portfolio "${portfolioName}".`, 'success');
            onImportSuccess();

            // Reset state
            setStagedFiles([]);
            setPortfolioName('');

        } catch (err: any) {
            addToast(`Import failed: ${err.message}`, 'error');
        } finally {
            setIsProcessing(false);
            setCsvHeaders([]);
            setSuggestedMapping({});
        }
    };

    const handleModalClose = () => {
        setIsModalOpen(false);
        setIsProcessing(false); // Cancel the whole process if mapping is cancelled
        setCsvHeaders([]);
        setSuggestedMapping({});
        addToast('Import cancelled.', 'info');
    };

    const handleDrag = useCallback((e: React.DragEvent<HTMLDivElement>) => { e.preventDefault(); e.stopPropagation(); setIsDragActive(e.type === "dragenter" || e.type === "dragover"); }, []);
    const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => { e.preventDefault(); e.stopPropagation(); setIsDragActive(false); handleFilesAdded(e.dataTransfer.files); }, []);
    const onButtonClick = () => fileInputRef.current?.click();

    return (
        <div className="space-y-6">
            {/* External API Import Section */}
            <ExternalApiImport onImportComplete={onImportSuccess} />

            {/* CSV Import Section */}
            <section className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
                <div className="flex items-center gap-2 mb-4">
                    <Icon name="database" className="h-6 w-6 text-brand-accent" />
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">Contact & List Ingestion Engine</h2>
                    <Tooltip content="Upload CSV files to import contacts, qualify leads, and build multi-touch outreach strategies.">
                        <Icon name="info" className="h-5 w-5 text-slate-400" />
                    </Tooltip>
                </div>

                <div
                    onDragEnter={handleDrag} onDragLeave={handleDrag} onDragOver={handleDrag} onDrop={handleDrop} onClick={onButtonClick}
                    className={`flex justify-center items-center w-full px-6 py-10 border-2 border-dashed rounded-lg cursor-pointer transition-colors
                    ${isDragActive ? 'border-brand-accent bg-sky-50 dark:bg-brand-accent/10' : 'border-slate-300 dark:border-slate-600 hover:border-slate-400 dark:hover:border-slate-500'}`}
                >
                    <input ref={fileInputRef} type="file" accept=".csv" className="hidden" multiple onChange={(e) => handleFilesAdded(e.target.files)} />
                    <div className="text-center">
                        <Icon name="upload" className="h-12 w-12 mx-auto text-slate-400 mb-3" />
                        <p className="text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-brand-accent">Click to upload</span> or drag and drop CSV files
                        </p>
                    </div>
                </div>

                {stagedFiles.length > 0 && (
                    <div className="mt-4 space-y-4">
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Files to Import ({stagedFiles.length})</h3>
                        <div>
                            <label htmlFor="portfolioName" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">New Portfolio Name</label>
                            <input
                                id="portfolioName"
                                type="text"
                                value={portfolioName}
                                onChange={(e) => setPortfolioName(e.target.value)}
                                placeholder="e.g., Q4 High Balance Placement"
                                disabled={isProcessing}
                                className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md"
                            />
                        </div>
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-2">
                            {stagedFiles.map(item => (
                                <div key={item.file.name} className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg">
                                    <Icon name="clipboard-list" className="h-5 w-5 text-slate-400 flex-shrink-0" />
                                    <p className="flex-1 text-sm font-medium text-slate-800 dark:text-white truncate">{item.file.name}</p>
                                    <button
                                        onClick={() => handleRemoveFile(item.file.name)}
                                        disabled={isProcessing}
                                        className="p-2 text-slate-400 hover:text-red-500 disabled:opacity-50"
                                        aria-label={`Remove ${item.file.name}`}
                                    >
                                        <Icon name="trash" className="h-5 w-5" />
                                    </button>
                                </div>
                            ))}
                        </div>
                        <div className="pt-4 border-t border-slate-200 dark:border-slate-700/50 flex justify-end">
                            <button
                                onClick={handleStartImport}
                                disabled={isProcessing}
                                className="flex items-center gap-2 bg-brand-accent text-white font-bold py-2 px-6 rounded-lg hover:bg-sky-500 disabled:opacity-50"
                            >
                                <Icon name={isProcessing ? 'spinner' : 'rocket'} className={`h-5 w-5 ${isProcessing ? 'animate-spin' : ''}`} />
                                {isProcessing ? 'Processing...' : 'Start Import'}
                            </button>
                        </div>
                    </div>
                )}

                <div className="mt-4 p-4 bg-slate-100 dark:bg-slate-800/50 rounded-lg">
                    <div className="flex justify-between items-center mb-3">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Required & Suggested CSV Headers</h4>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {REQUIRED_DB_FIELDS.map(field => (
                            <span key={field} className="bg-slate-200 dark:bg-slate-700 text-xs text-slate-600 dark:text-slate-300 px-2 py-1 rounded-full">{field}</span>
                        ))}
                    </div>
                </div>

                {isModalOpen && (
                    <MappingConfirmationModal
                        isOpen={isModalOpen}
                        onClose={handleModalClose}
                        onConfirm={handleConfirmMapping}
                        initialMapping={suggestedMapping}
                        csvHeaders={csvHeaders}
                        dbFields={REQUIRED_DB_FIELDS}
                    />
                )}
            </section>
        </div>
    );
};

export default CampaignImport;