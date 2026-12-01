import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Icon } from './Icon';

interface Option {
    value: string;
    label: string;
}

interface SearchableSelectProps {
    options: Option[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
}

const SearchableSelect: React.FC<SearchableSelectProps> = ({ options, value, onChange, placeholder = 'Select...', disabled = false, className }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const wrapperRef = useRef<HTMLDivElement>(null);

    const selectedOption = useMemo(() => options.find(opt => opt.value === value), [options, value]);

    const filteredOptions = useMemo(() =>
        options.filter(opt =>
            opt.label.toLowerCase().includes(searchTerm.toLowerCase())
        ),
        [options, searchTerm]
    );

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSelect = (option: Option) => {
        onChange(option.value);
        setIsOpen(false);
        setSearchTerm('');
    };

    const handleToggle = () => {
        if (!disabled) {
            setIsOpen(!isOpen);
            if (isOpen) {
                setSearchTerm('');
            }
        }
    };
    
    const baseClasses = "w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white";
    const disabledClasses = "disabled:opacity-50 disabled:bg-slate-100 dark:disabled:bg-slate-700 disabled:cursor-not-allowed";

    return (
        <div className={`relative ${className}`} ref={wrapperRef}>
            <button
                type="button"
                onClick={handleToggle}
                disabled={disabled}
                className={`${baseClasses} ${disabledClasses} flex items-center justify-between text-left text-sm`}
            >
                <span className={selectedOption ? 'truncate' : 'text-slate-400 dark:text-slate-500'}>
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
                <Icon name="chevron-down" className={`h-5 w-5 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            {isOpen && (
                <div className="absolute z-10 w-full mt-1 bg-white dark:bg-brand-secondary border border-slate-300 dark:border-slate-600 rounded-md shadow-lg max-h-60 overflow-y-auto">
                    <div className="p-2">
                        <div className="relative">
                             <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                             <input
                                type="text"
                                placeholder="Search..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full bg-slate-100 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-md py-1.5 pl-9 pr-3 text-sm text-slate-900 dark:text-white"
                                autoFocus
                            />
                        </div>
                    </div>
                    <ul>
                        {filteredOptions.length > 0 ? filteredOptions.map(option => (
                            <li
                                key={option.value}
                                onClick={() => handleSelect(option)}
                                className={`px-4 py-2 text-sm cursor-pointer hover:bg-brand-accent hover:text-white dark:hover:bg-brand-accent ${value === option.value ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300' : 'text-slate-800 dark:text-white'}`}
                            >
                                {option.label}
                            </li>
                        )) : (
                            <li className="px-4 py-2 text-sm text-slate-500">No options found.</li>
                        )}
                    </ul>
                </div>
            )}
        </div>
    );
};

export default SearchableSelect;
