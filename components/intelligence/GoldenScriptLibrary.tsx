
import React, { useState, useEffect, useMemo } from 'react';
import { GoldenScript, NodeData, Playbook, CanvasNodeData } from '../../types';
import { Icon } from '../Icon';
import UsageGuideBanner from '../UsageGuideBanner';
import { useToast } from '../../hooks/useToast';
import { apiService } from '../../services/apiService';
import Tooltip from '../Tooltip';
import GoldenScriptDetailModal from './GoldenScriptDetailModal';
import GoldenScriptImportModal from './GoldenScriptImportModal';

type Node<T = any> = any;
type Edge = any;

const TableSkeleton = () => (
    <div className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 animate-pulse">
         <div className="flex justify-between mb-6">
            <div className="h-8 w-48 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="flex gap-2">
                <div className="h-10 w-24 bg-slate-200 dark:bg-slate-700 rounded"></div>
            </div>
         </div>
         <div className="space-y-4">
             <div className="h-10 w-full bg-slate-200 dark:bg-slate-700 rounded"></div>
             {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 w-full bg-slate-200 dark:bg-slate-700 rounded"></div>
             ))}
         </div>
    </div>
);

const GoldenScriptLibrary: React.FC<{ scripts: GoldenScript[] }> = (props) => {
    const [scripts, setScripts] = useState<GoldenScript[]>(props.scripts || []);
    const [isLoading, setIsLoading] = useState(false);
    
    // Detail View State
    const [viewingScript, setViewingScript] = useState<GoldenScript | null>(null);

    // Import State
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    
    // Search & Sort State
    const [searchTerm, setSearchTerm] = useState('');
    const [sortConfig, setSortConfig] = useState<{ key: keyof GoldenScript, direction: 'asc' | 'desc' }>({ key: 'dateArchived', direction: 'desc' });

    const addToast = useToast();

    useEffect(() => {
        setScripts(props.scripts);
    }, [props.scripts]);

    // --- Import Logic ---
    const handleImport = async (scriptsToImport: Partial<GoldenScript>[]) => {
        try {
            const imported = await apiService.importGoldenScripts(scriptsToImport);
            setScripts(prev => [...imported, ...prev]);
            addToast(`Successfully imported ${imported.length} golden scripts.`, 'success');
        } catch (error: any) {
            addToast(`Import failed: ${error.message}`, 'error');
        }
    };

    // --- Search & Sort Logic ---
    const handleSort = (key: keyof GoldenScript) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const filteredScripts = useMemo(() => {
        let filtered = scripts.filter(s => 
            s.playbookName.toLowerCase().includes(searchTerm.toLowerCase()) ||
            s.persona.toLowerCase().includes(searchTerm.toLowerCase()) ||
            s.description.toLowerCase().includes(searchTerm.toLowerCase())
        );

        return filtered.sort((a, b) => {
            const aValue = a[sortConfig.key];
            const bValue = b[sortConfig.key];

            if (typeof aValue === 'string' && typeof bValue === 'string') {
                return sortConfig.direction === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
            }
            if (typeof aValue === 'number' && typeof bValue === 'number') {
                return sortConfig.direction === 'asc' ? aValue - bValue : bValue - aValue;
            }
            return 0;
        });
    }, [scripts, searchTerm, sortConfig]);

    if (isLoading) {
        return <TableSkeleton />;
    }

    return (
        <div className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-start gap-4">
                    <div className="bg-sky-100 dark:bg-brand-accent/20 text-sky-600 dark:text-brand-accent p-3 rounded-lg">
                        <Icon name="award" className="h-6 w-6" />
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Golden Script Library</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">A repository of your highest-performing "champion" playbooks, automatically archived based on performance.</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <div className="relative">
                        <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input 
                            type="text" 
                            placeholder="Search scripts..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md py-1.5 pl-9 pr-3 text-sm text-slate-900 dark:text-white focus:ring-1 focus:ring-brand-accent focus:border-brand-accent" 
                        />
                    </div>
                    <button onClick={() => setIsImportModalOpen(true)} className="flex items-center gap-2 bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 font-semibold py-2 px-4 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">
                        <Icon name="upload" className="h-5 w-5 text-slate-500 dark:text-slate-400" />
                        Import
                    </button>
                </div>
            </div>
            <UsageGuideBanner
                title="Using Golden Scripts"
                subtitle="Save and reuse your highest-performing conversation flows across campaigns"
                steps={[
                    'Save proven outreach or appointment scripts that consistently produce high customer engagement.',
                    'Use Import to bring in your company standard script or approved disclosure wording.',
                    'Review conversion scores periodically and retire outdated scripts when your offer or hours change.',
                ]}
                example="Import a tested 3-step script: (1) Friendly business intro -> (2) Quick qualification question -> (3) Confirm date & time."
            />
            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-slate-600 dark:text-brand-text">
                    <thead className="text-xs text-slate-500 dark:text-slate-300 uppercase bg-slate-50 dark:bg-slate-800/50">
                        <tr>
                            <th scope="col" className="px-6 py-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors" onClick={() => handleSort('playbookName')}>
                                <div className="flex items-center gap-1">
                                    Playbook / Persona
                                    {sortConfig.key === 'playbookName' && <Icon name="chevron-down" className={`h-3 w-3 transition-transform ${sortConfig.direction === 'asc' ? 'rotate-180' : ''}`} />}
                                </div>
                            </th>
                            <th scope="col" className="px-6 py-3 text-center cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors" onClick={() => handleSort('ptpRate')}>
                                <div className="flex items-center justify-center gap-1">
                                    PTP Rate
                                    {sortConfig.key === 'ptpRate' && <Icon name="chevron-down" className={`h-3 w-3 transition-transform ${sortConfig.direction === 'asc' ? 'rotate-180' : ''}`} />}
                                </div>
                            </th>
                            <th scope="col" className="px-6 py-3 text-center cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors" onClick={() => handleSort('avgSentiment')}>
                                <div className="flex items-center justify-center gap-1">
                                    Avg. Sentiment
                                    {sortConfig.key === 'avgSentiment' && <Icon name="chevron-down" className={`h-3 w-3 transition-transform ${sortConfig.direction === 'asc' ? 'rotate-180' : ''}`} />}
                                </div>
                            </th>
                            <th scope="col" className="px-6 py-3 text-center cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors" onClick={() => handleSort('complianceScore')}>
                                <div className="flex items-center justify-center gap-1">
                                    Compliance Score
                                    {sortConfig.key === 'complianceScore' && <Icon name="chevron-down" className={`h-3 w-3 transition-transform ${sortConfig.direction === 'asc' ? 'rotate-180' : ''}`} />}
                                </div>
                            </th>
                            <th scope="col" className="px-6 py-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors" onClick={() => handleSort('dateArchived')}>
                                <div className="flex items-center gap-1">
                                    Archived
                                    {sortConfig.key === 'dateArchived' && <Icon name="chevron-down" className={`h-3 w-3 transition-transform ${sortConfig.direction === 'asc' ? 'rotate-180' : ''}`} />}
                                </div>
                            </th>
                            <th scope="col" className="px-6 py-3 text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredScripts.length === 0 && (
                            <tr>
                                <td colSpan={6} className="text-center py-8 text-slate-500 dark:text-slate-400">No scripts found matching your search.</td>
                            </tr>
                        )}
                        {filteredScripts.map(script => (
                            <tr key={script.id} className="border-b border-slate-200 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                <td className="px-6 py-4">
                                    <p className="font-semibold text-slate-900 dark:text-white cursor-pointer hover:text-sky-600" onClick={() => setViewingScript(script)}>{script.playbookName}</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">Persona: {script.persona}</p>
                                    {script.generatedPlaybookId && (
                                        <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-xs font-medium">
                                            <Icon name="check" className="h-3 w-3" /> Playbook Generated
                                        </div>
                                    )}
                                </td>
                                <td className="px-6 py-4 text-center font-bold text-green-600 dark:text-green-400">{script.ptpRate.toFixed(1)}%</td>
                                <td className="px-6 py-4 text-center font-bold text-sky-600 dark:text-sky-400">{script.avgSentiment.toFixed(1)}</td>
                                <td className="px-6 py-4 text-center font-bold text-slate-800 dark:text-white">{script.complianceScore.toFixed(1)}%</td>
                                <td className="px-6 py-4">{new Date(script.dateArchived).toLocaleDateString()}</td>
                                <td className="px-6 py-4 text-center">
                                    <div className="flex items-center justify-center gap-2">
                                        <Tooltip content="View Details">
                                            <button onClick={() => setViewingScript(script)} className="p-2 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700">
                                                <Icon name="eye" className="h-5 w-5 text-slate-500"/>
                                            </button>
                                        </Tooltip>
                                        {script.generatedPlaybookId && (
                                            <Tooltip content="Playbook Already Created">
                                                <button className="p-2 rounded-md opacity-50 cursor-default">
                                                    <Icon name="drip" className="h-5 w-5 text-green-600"/>
                                                </button>
                                            </Tooltip>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            
            <GoldenScriptDetailModal 
                isOpen={!!viewingScript}
                onClose={() => setViewingScript(null)}
                script={viewingScript}
            />

            <GoldenScriptImportModal 
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                onImport={handleImport}
            />
        </div>
    );
};

export default GoldenScriptLibrary;
