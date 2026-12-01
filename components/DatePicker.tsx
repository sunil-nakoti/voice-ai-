import React, { useState, useEffect, useRef } from 'react';
import { Icon } from './Icon';

interface DatePickerProps {
    value: string; // YYYY-MM-DD
    onChange: (value: string) => void;
}

const DatePicker: React.FC<DatePickerProps> = ({ value, onChange }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [displayDate, setDisplayDate] = useState(value ? new Date(value + 'T00:00:00') : new Date());
    const wrapperRef = useRef<HTMLDivElement>(null);

    const selectedDate = value ? new Date(value + 'T00:00:00') : null;

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);
    
    useEffect(() => {
      setDisplayDate(value ? new Date(value + 'T00:00:00') : new Date());
    }, [value]);

    const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
    const getFirstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

    const generateCalendar = () => {
        const year = displayDate.getFullYear();
        const month = displayDate.getMonth();
        const daysInMonth = getDaysInMonth(year, month);
        const firstDay = getFirstDayOfMonth(year, month);

        const dates = [];
        for (let i = 0; i < firstDay; i++) {
            dates.push(<div key={`empty-start-${i}`} className="p-1"></div>);
        }

        for (let i = 1; i <= daysInMonth; i++) {
            const date = new Date(year, month, i);
            const isSelected = selectedDate && date.toDateString() === selectedDate.toDateString();
            const isToday = new Date().toDateString() === date.toDateString();

            let classNames = 'w-9 h-9 flex items-center justify-center rounded-full cursor-pointer transition-colors text-sm ';
            if (isSelected) {
                classNames += 'bg-brand-accent text-white font-bold ';
            } else if (isToday) {
                classNames += 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 font-semibold ';
            } else {
                classNames += 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 ';
            }

            dates.push(
                <div key={i} className={classNames} onClick={() => handleDateSelect(date)}>
                    {i}
                </div>
            );
        }
        return dates;
    };

    const handleDateSelect = (date: Date) => {
        onChange(date.toISOString().split('T')[0]);
        setIsOpen(false);
    };

    const changeMonth = (delta: number) => {
        setDisplayDate(prev => {
            const newDate = new Date(prev);
            newDate.setMonth(newDate.getMonth() + delta);
            return newDate;
        });
    };

    const formattedDate = value ? new Date(value + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'Select date';

    return (
        <div className="relative" ref={wrapperRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="w-full bg-transparent text-sm text-slate-600 dark:text-slate-300 border-none focus:ring-0 px-2 py-1 outline-none flex items-center"
            >
                <Icon name="calendar" className="h-4 w-4 mr-2" />
                <span>{formattedDate}</span>
            </button>
            
            {isOpen && (
                 <div className="absolute z-10 w-80 mt-2 bg-white dark:bg-brand-secondary border border-slate-300 dark:border-slate-600 rounded-md shadow-lg p-4">
                    <div className="flex items-center justify-between mb-4">
                        <button onClick={() => changeMonth(-1)} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700"><Icon name="arrow-right" className="h-5 w-5 rotate-180" /></button>
                        <div className="font-semibold text-slate-800 dark:text-white">
                            {displayDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
                        </div>
                        <button onClick={() => changeMonth(1)} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700"><Icon name="arrow-right" className="h-5 w-5" /></button>
                    </div>
                    <div className="grid grid-cols-7 gap-1 text-center text-xs text-slate-500 dark:text-slate-400">
                        {daysOfWeek.map(day => <div key={day}>{day}</div>)}
                    </div>
                    <div className="grid grid-cols-7 gap-1 mt-2 place-items-center">
                        {generateCalendar()}
                    </div>
                </div>
            )}
        </div>
    );
};

export default DatePicker;
