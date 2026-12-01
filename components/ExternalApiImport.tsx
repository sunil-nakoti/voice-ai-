import React, { useState, useEffect } from 'react';
import { apiService } from '../services/apiService';
import { useToast } from '../hooks/useToast';

interface ExternalApiImportProps {
    onImportComplete?: () => void;
}

const ExternalApiImport: React.FC<ExternalApiImportProps> = ({ onImportComplete }) => {
    const [apiUrl, setApiUrl] = useState('https://debtct.com/api/data-export/export-all?apiKey=YOUR_API_KEY');
    const [portfolioName, setPortfolioName] = useState('');
    const [isNewPortfolio, setIsNewPortfolio] = useState(true);
    const [portfolios, setPortfolios] = useState<any[]>([]);
    const [autoStartCampaign, setAutoStartCampaign] = useState(false);

    // Get Data state
    const [fetching, setFetching] = useState(false);
    const [fetchProgress, setFetchProgress] = useState('');
    const [fetchedData, setFetchedData] = useState<any[]>([]);
    const [fetchStats, setFetchStats] = useState<any>(null);
    const [tablePage, setTablePage] = useState(1);
    const TABLE_PAGE_SIZE = 50;

    // Import state
    const [importing, setImporting] = useState(false);
    const [importProgress, setImportProgress] = useState('');
    const [importStats, setImportStats] = useState<any>(null);

    const addToast = useToast();

    useEffect(() => {
        apiService.getPortfolios().then(setPortfolios).catch(() => {});
    }, []);

    const handleGetData = async () => {
        if (!apiUrl) { addToast('API URL is required', 'warning'); return; }

        setFetching(true);
        setFetchedData([]);
        setFetchStats(null);
        setFetchProgress('Connecting to API...');

        try {
            const data = await apiService.previewExternalData(apiUrl, (progressData) => {
                if (progressData.type === 'progress' || progressData.type === 'status') {
                    setFetchProgress(progressData.message || '');
                } else if (progressData.type === 'records') {
                    setFetchedData(prev => [...prev, ...progressData.records]);
                    // Show table as soon as first batch arrives
                    setFetchStats(prev => prev || { totalRecords: 0, totalBalance: 0, averageBalance: 0, availableFields: [] });
                } else if (progressData.type === 'complete') {
                    setFetchProgress('Done!');
                    setFetchStats({
                        totalRecords: progressData.data?.totalRecords,
                        totalBalance: progressData.data?.totalBalance,
                        averageBalance: progressData.data?.averageBalance,
                        availableFields: progressData.data?.availableFields,
                    });
                }
            });

            if (data) {
                setTablePage(1);
                addToast(`Fetched ${data.totalRecords} records successfully`, 'success');
            }
        } catch (error: any) {
            addToast(error.message || 'Error fetching data', 'error');
        } finally {
            setFetching(false);
            setFetchProgress('');
        }
    };

    const handleImport = async () => {
        if (!apiUrl || !portfolioName) {
            addToast('API URL and Portfolio name are required', 'warning');
            return;
        }

        setImporting(true);
        setImportStats(null);
        setImportProgress('Starting import...');

        try {
            await apiService.importFromExternalApi(apiUrl, portfolioName, autoStartCampaign, (data) => {
                if (data.type === 'progress' || data.type === 'status') {
                    setImportProgress(data.message || '');
                    if (data.imported !== undefined) {
                        setImportStats({ imported: data.imported, total: data.total, percentage: data.percentage });
                    }
                } else if (data.type === 'complete') {
                    setImportProgress('');
                    setImportStats({
                        imported: data.totalAccounts,
                        total: data.totalAccounts,
                        totalBalance: data.totalBalance,
                        percentage: 100,
                        done: true,
                    });
                    addToast(`${data.totalAccounts} accounts imported successfully!`, 'success');
                    if (onImportComplete) onImportComplete();
                }
            });
        } catch (error: any) {
            addToast(error.message || 'Error importing data', 'error');
        } finally {
            setImporting(false);
            setImportProgress('');
        }
    };

    return (
        <section className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-1">🌐 External API Data Import</h2>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">Fetch data from external system to create portfolio and run campaigns</p>

            {/* API URL */}
            <div className="mb-4">
                <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">API URL</label>
                <input
                    type="text"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    disabled={fetching || importing}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white focus:outline-none focus:border-brand-accent disabled:opacity-50"
                />
            </div>

            {/* Get Data Button */}
            <button
                onClick={handleGetData}
                disabled={fetching || importing || !apiUrl}
                className="w-full mb-6 px-4 py-3 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-400 dark:disabled:bg-slate-600 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
            >
                {fetching ? (
                    <>
                        <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>{fetchProgress || 'Fetching...'}</span>
                    </>
                ) : '🔍 Get Data'}
            </button>

            {/* Fetched Data Preview Table */}
            {fetchStats && (
                <div className="mb-6">
                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-3 mb-4">
                        <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-center">
                            <p className="text-xs text-slate-500 dark:text-slate-400">Total Records</p>
                            <p className="text-2xl font-bold text-slate-900 dark:text-white">{fetchStats.totalRecords?.toLocaleString()}</p>
                        </div>
                        <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-center">
                            <p className="text-xs text-slate-500 dark:text-slate-400">Total Balance</p>
                            <p className="text-2xl font-bold text-slate-900 dark:text-white">${fetchStats.totalBalance?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                        </div>
                        <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-center">
                            <p className="text-xs text-slate-500 dark:text-slate-400">Avg Balance</p>
                            <p className="text-2xl font-bold text-slate-900 dark:text-white">${fetchStats.averageBalance?.toFixed(0)}</p>
                        </div>
                    </div>

                    {/* Preview Table */}
                    {fetchedData.length > 0 && (() => {
                        const cols = ['accountId', 'firstName', 'lastName', 'creditorName', 'balance', 'state', 'city', 'zip', 'phone', 'emailAddress', 'dqi'];
                        const totalTablePages = Math.ceil(fetchedData.length / TABLE_PAGE_SIZE);
                        const pageData = fetchedData.slice((tablePage - 1) * TABLE_PAGE_SIZE, tablePage * TABLE_PAGE_SIZE);
                        return (
                        <div className="mb-4">
                            <div className="flex items-center justify-between mb-2">
                                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                                    All Records ({fetchedData.length.toLocaleString()} total)
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Page {tablePage} of {totalTablePages}
                                </p>
                            </div>
                            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
                                <div className="max-h-96 overflow-y-auto">
                                    <table className="w-full text-xs text-left">
                                        <thead className="bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 sticky top-0">
                                            <tr>
                                                <th className="px-3 py-2 font-medium">#</th>
                                                {cols.map(col => (
                                                    <th key={col} className="px-3 py-2 font-medium whitespace-nowrap">{col}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                                            {pageData.map((row: any, i: number) => (
                                                <tr key={i} className="bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/50">
                                                    <td className="px-3 py-2 text-slate-400">{(tablePage - 1) * TABLE_PAGE_SIZE + i + 1}</td>
                                                    {cols.map(col => (
                                                        <td key={col} className="px-3 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap max-w-[160px] truncate">
                                                            {col === 'balance' ? `$${parseFloat(row[col] || 0).toFixed(2)}` : String(row[col] ?? '-')}
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                            {/* Pagination Controls */}
                            <div className="flex items-center justify-between mt-2">
                                <button onClick={() => setTablePage(p => Math.max(1, p - 1))} disabled={tablePage === 1}
                                    className="px-3 py-1 text-xs bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded disabled:opacity-40 hover:bg-slate-300 dark:hover:bg-slate-600">
                                    ← Prev
                                </button>
                                <div className="flex gap-1">
                                    {Array.from({ length: Math.min(5, totalTablePages) }, (_, i) => {
                                        const start = Math.max(1, Math.min(tablePage - 2, totalTablePages - 4));
                                        const p = start + i;
                                        return (
                                            <button key={p} onClick={() => setTablePage(p)}
                                                className={`px-2 py-1 text-xs rounded ${tablePage === p ? 'bg-brand-accent text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600'}`}>
                                                {p}
                                            </button>
                                        );
                                    })}
                                </div>
                                <button onClick={() => setTablePage(p => Math.min(totalTablePages, p + 1))} disabled={tablePage === totalTablePages}
                                    className="px-3 py-1 text-xs bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded disabled:opacity-40 hover:bg-slate-300 dark:hover:bg-slate-600">
                                    Next →
                                </button>
                            </div>
                        </div>
                        );
                    })()}

                    {/* Import Config */}
                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Import Configuration</h3>

                        {/* Portfolio Selection */}
                        <div className="mb-3">
                            <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Portfolio *</label>
                            <div className="flex gap-2 mb-2">
                                <button type="button" onClick={() => { setIsNewPortfolio(false); setPortfolioName(''); }}
                                    className={`flex-1 px-3 py-1.5 rounded text-sm font-medium transition-colors ${!isNewPortfolio ? 'bg-brand-accent text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                                    Existing Portfolio
                                </button>
                                <button type="button" onClick={() => { setIsNewPortfolio(true); setPortfolioName(''); }}
                                    className={`flex-1 px-3 py-1.5 rounded text-sm font-medium transition-colors ${isNewPortfolio ? 'bg-brand-accent text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                                    New Portfolio
                                </button>
                            </div>
                            {isNewPortfolio ? (
                                <input type="text" value={portfolioName} onChange={(e) => setPortfolioName(e.target.value)}
                                    placeholder="Enter new portfolio name" disabled={importing}
                                    className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-white focus:outline-none focus:border-brand-accent disabled:opacity-50 text-sm" />
                            ) : (
                                <select value={portfolioName} onChange={(e) => setPortfolioName(e.target.value)} disabled={importing}
                                    className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-white focus:outline-none focus:border-brand-accent disabled:opacity-50 text-sm">
                                    <option value="">Select a portfolio</option>
                                    {portfolios.map((p) => (
                                        <option key={p._id} value={p.name}>{p.name} ({p.numberOfAccounts} accounts)</option>
                                    ))}
                                </select>
                            )}
                        </div>

                        {/* Import Button */}
                        <button onClick={handleImport} disabled={importing || !portfolioName || importStats?.done}
                            className="w-full px-4 py-3 bg-green-600 hover:bg-green-700 disabled:bg-slate-400 dark:disabled:bg-slate-600 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2">
                            {importing ? (
                                <>
                                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    <span>{importProgress || 'Importing...'}</span>
                                </>
                            ) : `✅ Import ${fetchStats.totalRecords?.toLocaleString()} Records`}
                        </button>

                        {/* Import Progress */}
                        {importStats && (
                            <div className="mt-3 p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                                {importStats.done ? (
                                    <div className="text-center">
                                        <p className="text-green-600 dark:text-green-400 font-semibold">✅ Import Complete!</p>
                                        <p className="text-slate-600 dark:text-slate-400 text-sm">{importStats.imported?.toLocaleString()} accounts imported · ${importStats.totalBalance?.toLocaleString(undefined, { maximumFractionDigits: 0 })} total balance</p>
                                    </div>
                                ) : (
                                    <div>
                                        <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                                            <span>{importStats.imported?.toLocaleString()} / {importStats.total?.toLocaleString()}</span>
                                            <span>{importStats.percentage}%</span>
                                        </div>
                                        <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2">
                                            <div className="bg-green-500 h-2 rounded-full transition-all" style={{ width: `${importStats.percentage}%` }}></div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
};

export default ExternalApiImport;
