import React, { useState, useRef, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

interface TooltipProps {
  content: string;
  children: React.ReactNode;
  position?: 'bottom' | 'top' | 'left' | 'right';
  disabled?: boolean;
}

const Tooltip: React.FC<TooltipProps> = ({ content, children, position: initialPosition = 'bottom', disabled = false }) => {
    const [isVisible, setIsVisible] = useState(false);
    const [styles, setStyles] = useState<React.CSSProperties>({ opacity: 0 }); // Start with opacity 0 to prevent flicker
    const triggerRef = useRef<HTMLSpanElement>(null);
    const tooltipRef = useRef<HTMLDivElement>(null);
    
    const showTooltip = useCallback(() => !disabled && setIsVisible(true), [disabled]);
    const hideTooltip = useCallback(() => setIsVisible(false), []);

    useLayoutEffect(() => {
        if (isVisible && triggerRef.current && tooltipRef.current) {
            const triggerRect = triggerRef.current.getBoundingClientRect();
            const tooltipNode = tooltipRef.current;
            const tooltipRect = tooltipNode.getBoundingClientRect();
            const { innerWidth, innerHeight } = window;
            const margin = 8;

            let top = 0;
            let left = 0;
            
            const pos = {
                top: triggerRect.top - tooltipRect.height - margin,
                bottom: triggerRect.bottom + margin,
                left: triggerRect.left - tooltipRect.width - margin,
                right: triggerRect.right + margin,
                hCenter: triggerRect.left + (triggerRect.width / 2) - (tooltipRect.width / 2),
                vCenter: triggerRect.top + (triggerRect.height / 2) - (tooltipRect.height / 2),
            };
            
            switch(initialPosition) {
                case 'top': top = pos.top; left = pos.hCenter; break;
                case 'bottom': top = pos.bottom; left = pos.hCenter; break;
                case 'left': top = pos.vCenter; left = pos.left; break;
                case 'right': top = pos.vCenter; left = pos.right; break;
            }

            if (top < margin && initialPosition === 'top') top = pos.bottom;
            if (top + tooltipRect.height > innerHeight - margin && initialPosition === 'bottom') top = pos.top;
            if (left < margin && initialPosition === 'left') left = pos.right;
            if (left + tooltipRect.width > innerWidth - margin && initialPosition === 'right') left = pos.left;

            top = Math.max(margin, Math.min(top, innerHeight - tooltipRect.height - margin));
            left = Math.max(margin, Math.min(left, innerWidth - tooltipRect.width - margin));

            setStyles({
                position: 'fixed',
                top: `${top}px`,
                left: `${left}px`,
                opacity: 1,
            });
        }
    }, [isVisible, initialPosition]);

    const tooltipElement = isVisible && (
        createPortal(
            <div
                ref={tooltipRef}
                style={styles}
                className="z-[999] w-max max-w-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-left text-xs text-slate-700 dark:text-white shadow-lg pointer-events-none transition-opacity duration-200"
            >
                {content}
            </div>,
            document.body
        )
    );

    return (
        <>
            <span
                ref={triggerRef}
                onMouseEnter={showTooltip}
                onMouseLeave={hideTooltip}
                onFocus={showTooltip}
                onBlur={hideTooltip}
            >
                {children}
            </span>
            {tooltipElement}
        </>
    );
};

export default Tooltip;
