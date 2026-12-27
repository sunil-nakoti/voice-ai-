
import React, { useState, useEffect, useRef } from 'react';
import { TrainingExample } from '../types';
import { Icon } from './Icon';
import TrainingUploadModal from './TrainingUploadModal';
import Tooltip from './Tooltip';
import UsageGuideBanner from './UsageGuideBanner';
import { apiService } from '../services/apiService';
import { useToast } from '../hooks/useToast';
import ConfirmationModal from './ConfirmationModal';

// Simple modal to display mock transcript
const TranscriptModal: React.FC<{ title: string; onClose: () => void; }> = ({ title, onClose }) => (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-700 flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">Transcript: {title}</h2>
                <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"><Icon name="x" className="h-6 w-6" /></button>
            </div>
            <div className="p-6 space-y-2 text-sm text-slate-700 dark:text-slate-300 overflow-y-auto max-h-[60vh]">
                {/* [Hydrogen 4] Original mock transcript said: Hello, this is a call from a debt collector... Debtor: This is he... outstanding balance */}
                <p><strong>Agent:</strong> Hello, this is an automated outreach specialist calling on a recorded line. May I speak with John Doe?</p>
                <p><strong>Contact:</strong> This is he.</p>
                <p><strong>Agent:</strong> I'm calling regarding your recent inquiry with us... (This is a mock transcript)</p>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end">
                <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg">Close</button>
            </div>
        </div>
    </div>
);


interface TrainingExampleCardProps {
    example: TrainingExample;
    onDelete: (example: TrainingExample) => void;
    onAudioToggle: (example: TrainingExample) => void;
    playingState: { id: string | null; isPaused: boolean };
    onViewTranscript: (example: TrainingExample) => void;
}

const TrainingExampleCard: React.FC<TrainingExampleCardProps> = ({ example, onDelete, onAudioToggle, playingState, onViewTranscript }) => {
    const isPlaying = playingState.id === example.id && !playingState.isPaused;
    
    return (
        <div className="bg-slate-100 dark:bg-slate-800/50 p-4 rounded-lg flex items-center justify-between">
            <div>
                <p className="font-semibold text-slate-900 dark:text-white">{example.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Uploaded: {new Date(example.uploadedAt).toLocaleDateString()}</p>
            </div>
            <div className="flex items-center gap-2">
                {example.hasAudio && (
                    <Tooltip content={isPlaying ? 'Pause Audio' : 'Play Audio'}>
                        <button onClick={() => onAudioToggle(example)} className="p-2 text-slate-500 dark:text-slate-400 hover:text-sky-500 dark:hover:text-sky-400 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                            <Icon name={isPlaying ? 'pause' : 'play'} className="h-5 w-5" />
                        </button>
                    </Tooltip>
                )}
                {example.hasTranscript && (
                    <Tooltip content="View Transcript">
                         <button onClick={() => onViewTranscript(example)} className="p-2 text-slate-500 dark:text-slate-400 hover:text-sky-500 dark:hover:text-sky-400 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                            <Icon name="reports" className="h-5 w-5" />
                        </button>
                    </Tooltip>
                )}
                <Tooltip content="Delete Example">
                    <button onClick={() => onDelete(example)} className="p-2 text-slate-500 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                        <Icon name="trash" className="h-5 w-5" />
                    </button>
                </Tooltip>
            </div>
        </div>
    );
};

interface TrainingColumnProps {
    title: string;
    description: string;
    examples: TrainingExample[];
    color: 'green' | 'red';
    tooltip: string;
    onDelete: (example: TrainingExample) => void;
    onAudioToggle: (example: TrainingExample) => void;
    playingState: { id: string | null; isPaused: boolean };
    onViewTranscript: (example: TrainingExample) => void;
}

const TrainingColumn: React.FC<TrainingColumnProps> = ({ title, description, examples, color, tooltip, onDelete, onAudioToggle, playingState, onViewTranscript }) => (
    <div className={`bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border-t-4 ${color === 'green' ? 'border-brand-success' : 'border-brand-danger'}`}>
        <div className="flex items-center gap-3 mb-2">
            <Icon name={color === 'green' ? 'check' : 'warning'} className={`h-6 w-6 ${color === 'green' ? 'text-brand-success' : 'text-brand-danger'}`} />
            <div className="flex items-center gap-2">
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white">{title}</h3>
                <Tooltip content={tooltip}>
                    <Icon name="info" className="h-5 w-5 text-slate-400" />
                </Tooltip>
            </div>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">{description}</p>
        <div className="space-y-3">
            {examples.map(ex => <TrainingExampleCard key={ex.id} example={ex} onDelete={onDelete} onAudioToggle={onAudioToggle} playingState={playingState} onViewTranscript={onViewTranscript} />)}
        </div>
    </div>
);

const TrainingCenter: React.FC = () => {
    const [trainingExamples, setTrainingExamples] = useState<TrainingExample[]>([]);
    const [loading, setLoading] = useState(true);
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [exampleToDelete, setExampleToDelete] = useState<TrainingExample | null>(null);
    const [viewingTranscript, setViewingTranscript] = useState<TrainingExample | null>(null);
    const [playingState, setPlayingState] = useState<{ id: string | null; isPaused: boolean }>({ id: null, isPaused: false });
    const addToast = useToast();
    const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

    useEffect(() => {
        apiService.getTrainingExamples().then(data => {
            setTrainingExamples(data);
            setLoading(false);
        }).catch(() => {
            addToast('Failed to load training data.', 'error');
            setLoading(false);
        });
    }, [addToast]);
    
    // Cleanup synth on unmount
    useEffect(() => {
        return () => window.speechSynthesis.cancel();
    }, []);

    const handleAudioToggle = (example: TrainingExample) => {
        const synth = window.speechSynthesis;
        const isCurrentlyPlayingThis = playingState.id === example.id && synth.speaking;

        if (isCurrentlyPlayingThis) {
            if (synth.paused) {
                synth.resume();
                setPlayingState({ id: example.id, isPaused: false });
            } else {
                synth.pause();
                setPlayingState({ id: example.id, isPaused: true });
            }
        } else {
            // Stop any other audio
            synth.cancel();

            const utterance = new SpeechSynthesisUtterance(`This is an audio sample for the training example titled: ${example.title}`);
            utteranceRef.current = utterance;

            utterance.onend = () => {
                if (utteranceRef.current === utterance) {
                    setPlayingState({ id: null, isPaused: false });
                    utteranceRef.current = null;
                }
            };
            utterance.onerror = (e) => {
                addToast(`Audio error: ${e.error}`, 'error');
                 if (utteranceRef.current === utterance) {
                    setPlayingState({ id: null, isPaused: false });
                    utteranceRef.current = null;
                }
            };

            synth.speak(utterance);
            setPlayingState({ id: example.id, isPaused: false });
        }
    };


    const handleSaveExample = async (newExampleData: Omit<TrainingExample, 'id' | 'uploadedAt'>) => {
        try {
            const newExample = await apiService.createTrainingExample(newExampleData);
            setTrainingExamples(prev => [newExample, ...prev]);
            addToast('Training example uploaded!', 'success');
        } catch (error) {
            addToast('Failed to upload example.', 'error');
        }
    };
    
    const confirmDelete = async () => {
        if (!exampleToDelete) return;
        try {
            await apiService.deleteTrainingExample(exampleToDelete.id);
            setTrainingExamples(prev => prev.filter(ex => ex.id !== exampleToDelete.id));
            addToast(`Example "${exampleToDelete.title}" deleted.`, 'success');
        } catch (error) {
            addToast('Failed to delete example.', 'error');
        } finally {
            setExampleToDelete(null);
        }
    };

    const goodExamples = trainingExamples.filter(e => e.type === 'good');
    const badExamples = trainingExamples.filter(e => e.type === 'bad');

    if (loading) {
        return <div>Loading...</div>
    }

    return (
        <section>
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                    <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">AI Agent Training Center</h2>
                    <Tooltip content="Upload and evaluate call recordings and transcripts to train high-performing AI personas.">
                        <Icon name="info" className="h-5 w-5 text-slate-400" />
                    </Tooltip>
                </div>
                 <button 
                    onClick={() => setIsUploadModalOpen(true)}
                    className="flex items-center gap-2 bg-brand-accent text-white font-bold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors">
                    <Icon name="upload" className="h-5 w-5" />
                    Upload Training Example
                </button>
            </div>

            <UsageGuideBanner
                title="How Voice Training Improves Your Agents"
                subtitle="Train your AI voice tone and objection handling using real call examples"
                steps={[
                    'Upload 2 to 3 recordings or transcripts of your best real calls under High-Converting Exemplars.',
                    'Include calls that show how your team greets customers, confirms dates, and handles common questions.',
                    'Keep uploaded examples clear and free of background noise so your AI learns the right phrasing and pacing.',
                    'Review your agents after adding examples to make sure their greeting and tone match your business style.',
                ]}
                example="Upload a 60-second recording showing how your top rep greets a prospect warmly, answers pricing questions, and confirms a callback slot."
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <TrainingColumn
                    title="High-Converting Exemplars"
                    description="Verified call recordings demonstrating effective qualification, natural objection handling, and successful appointment booking."
                    examples={goodExamples}
                    color="green"
                    tooltip="The AI studies these winning patterns to improve conversational rapport and conversion rates."
                    onDelete={setExampleToDelete}
                    onAudioToggle={handleAudioToggle}
                    playingState={playingState}
                    onViewTranscript={setViewingTranscript}
                />
                <TrainingColumn
                    title="Agent Simulator Behavioral Tuning"
                    description="Conversational tuning of pause-times, empathetic responses, and tone mirroring for higher PTP rates."
                    examples={badExamples}
                    color="red"
                    tooltip="Agent Simulator learns from corrective feedback to improve conversational flow and emotional responsiveness."
                    onDelete={setExampleToDelete}
                    onAudioToggle={handleAudioToggle}
                    playingState={playingState}
                    onViewTranscript={setViewingTranscript}
                />
            </div>

            <TrainingUploadModal 
                isOpen={isUploadModalOpen}
                onClose={() => setIsUploadModalOpen(false)}
                onSave={handleSaveExample}
            />

            {exampleToDelete && (
                 <ConfirmationModal
                    isOpen={!!exampleToDelete}
                    onClose={() => setExampleToDelete(null)}
                    onConfirm={confirmDelete}
                    title="Delete Training Example"
                    confirmText="Delete"
                    confirmVariant="danger"
                    icon="trash"
                >
                    <p>Are you sure you want to delete the example <strong className="text-slate-900 dark:text-white">"{exampleToDelete.title}"</strong>?</p>
                </ConfirmationModal>
            )}

            {viewingTranscript && (
                <TranscriptModal title={viewingTranscript.title} onClose={() => setViewingTranscript(null)} />
            )}
        </section>
    );
};

export default TrainingCenter;