import React, { useState, useEffect, useRef } from 'react';
import { Icon } from '../Icon';
import { apiService } from '../../services/apiService';
import Tooltip from '../Tooltip';

type Message = {
    sender: 'user' | 'ai' | 'system';
    text: string;
    suggestions?: string[];
};

interface AiChatbotWidgetProps {
    contactData?: any;
}

const AiChatbotWidget: React.FC<AiChatbotWidgetProps> = ({ contactData }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [inputValue, setInputValue] = useState('');
    const chatEndRef = useRef<HTMLDivElement>(null);

    const CHAT_HISTORY_KEY = 'arc-ai-chat-history';

    const getInitialMessages = (): Message[] => {
        // [Hydrogen 4] Original: "Hello! I'm the Agent Simulator Assistant..."
        const initialAiMessage: Message = {
            sender: 'ai',
            text: "Hello! I'm the VoiceAgent Assistant. How can I help you with your campaigns, agents, or clients today?",
            suggestions: [
                "Give me a summary of my active campaigns.",
                "Which agent has the highest connection rate?",
                "Show me today's call performance.",
            ]
        };

        /* [Hydrogen 4] Removed legacy Debtor Payment Portal context
        if (contactData) {
            const contextMessage: Message = {
                sender: 'system',
                text: `CONTEXT: The user is a contact viewing the payment portal. Their details are: Name: ${contactData.fullname}, Account: ${contactData.accountnumber}, Balance: $${contactData.currentbalance}, Creditor: ${contactData.creditorName}. Settlement Offer: ${contactData.settlementOfferPercentage}%. Payment Plan Options: ${contactData.paymentPlanOptions}.`
            };
            initialAiMessage.text = `Hello ${contactData.fullname}! I'm here to help with your account. What can I assist you with today?`;
            initialAiMessage.suggestions = [
                "What are my payment options?",
                "Can I get a better settlement?",
                "Request a call back."
            ];
            return [contextMessage, initialAiMessage];
        }
        */

        return [initialAiMessage];
    };

    const [messages, setMessages] = useState<Message[]>(() => {
        if (contactData) return getInitialMessages();
        try {
            const savedMessages = localStorage.getItem(CHAT_HISTORY_KEY);
            return savedMessages ? JSON.parse(savedMessages) : getInitialMessages();
        } catch (error) {
            console.error('Failed to parse chat history:', error);
            return getInitialMessages();
        }
    });

    useEffect(() => {
        if (!contactData) {
            localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(messages.map(m => ({ ...m, suggestions: [] })))); // Don't persist suggestions
        }
    }, [messages, contactData]);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleResetChat = () => {
        if (!contactData) {
            localStorage.removeItem(CHAT_HISTORY_KEY);
        }
        setMessages(getInitialMessages());
    };

    const handleSendMessage = async (text?: string) => {
        const messageText = text || inputValue;
        if (!messageText.trim() || isLoading) return;

        const userMessage: Message = { sender: 'user', text: messageText };

        const newMessagesForApi = [...messages.map(m => ({ ...m, suggestions: undefined })), userMessage];

        setMessages(newMessagesForApi);
        setInputValue('');
        setIsLoading(true);

        try {
            const response = await apiService.getChatbotResponse(newMessagesForApi);
            const aiMessage: Message = { sender: 'ai', text: response.text, suggestions: response.suggestions };
            setMessages(prev => [...prev, aiMessage]);
        } catch (error) {
            console.error("Chatbot API call failed:", error);
            const errorMessage: Message = { sender: 'ai', text: "I'm sorry, I'm having trouble connecting right now. Please try again in a moment." };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
        }
    };

    if (!isOpen) {
        return (
            <button
                onClick={() => setIsOpen(true)}
                className="fixed bottom-6 right-6 bg-brand-accent text-white w-16 h-16 rounded-full shadow-lg flex items-center justify-center hover:bg-sky-500 transition-transform hover:scale-110 z-50"
                aria-label="Open AI Assistant"
            >
                <Icon name="robot" className="h-8 w-8" />
            </button>
        );
    }

    const visibleMessages = messages.filter(msg => msg.sender !== 'system');

    return (
        <div className="fixed inset-4 md:inset-auto md:bottom-6 md:right-6 md:w-96 md:h-[600px] bg-white dark:bg-brand-secondary rounded-lg shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col z-50 animate-fade-in-down">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700 flex-shrink-0">
                <div className="flex items-center gap-2">
                    <Icon name="robot" className="h-6 w-6 text-brand-accent" />
                    <h3 className="font-bold text-slate-900 dark:text-white">Agent Simulator Assistant</h3>
                </div>
                <div className="flex items-center gap-1">
                    <Tooltip content="New Chat">
                        <button onClick={handleResetChat} className="p-2 text-slate-500 dark:text-slate-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
                            <Icon name="refresh" className="h-5 w-5" />
                        </button>
                    </Tooltip>
                    <button onClick={() => setIsOpen(false)} className="p-2 text-slate-500 dark:text-slate-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
                        <Icon name="x" className="h-5 w-5" />
                    </button>
                </div>
            </div>

            {/* Messages */}
            <div className="flex-1 p-4 overflow-y-auto space-y-4">
                {visibleMessages.map((msg, index) => (
                    <div key={index}>
                        <div className={`flex items-end gap-2 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-xs p-3 rounded-lg ${msg.sender === 'user' ? 'bg-brand-accent text-white rounded-br-none' : 'bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-white rounded-bl-none'}`}>
                                <p className="text-sm" dangerouslySetInnerHTML={{ __html: msg.text.replace(/\n/g, '<br />') }} />
                            </div>
                        </div>
                        {msg.suggestions && msg.suggestions.length > 0 && index === visibleMessages.length - 1 && !isLoading && (
                            <div className="space-y-2 pt-4">
                                {msg.suggestions.map((suggestion, i) => (
                                    <button
                                        key={i}
                                        onClick={() => handleSendMessage(suggestion)}
                                        className="w-full text-left text-sm p-3 bg-slate-100 dark:bg-slate-700/50 rounded-lg text-brand-accent font-semibold hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                                    >
                                        {suggestion}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                ))}
                {isLoading && (
                    <div className="flex justify-start">
                        <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-700">
                            <div className="flex items-center gap-2">
                                <span className="h-2 w-2 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                                <span className="h-2 w-2 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                                <span className="h-2 w-2 bg-slate-400 rounded-full animate-bounce"></span>
                            </div>
                        </div>
                    </div>
                )}
                <div ref={chatEndRef} />
            </div>

            {/* Input */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-700 flex-shrink-0">
                <div className="relative">
                    <input
                        type="text"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                        placeholder="Ask a question..."
                        className="w-full p-3 pr-12 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg text-slate-900 dark:text-white"
                    />
                    <button onClick={() => handleSendMessage()} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 dark:text-slate-400 hover:text-brand-accent dark:hover:text-brand-accent">
                        <Icon name="arrow-right" className="h-6 w-6" />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AiChatbotWidget;