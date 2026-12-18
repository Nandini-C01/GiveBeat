import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Loader2, Search, X } from 'lucide-react';

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableSelectProps {
  id?: string;
  label: string;
  required?: boolean;
  value: string;
  options: SearchableOption[];
  placeholder: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  loading?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  manualFallbackLabel?: string;
  onManualFallback?: () => void;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  id,
  label,
  required,
  value,
  options,
  placeholder,
  searchPlaceholder = 'Search...',
  emptyMessage = 'No matching options found',
  loading = false,
  disabled = false,
  onChange,
  manualFallbackLabel,
  onManualFallback,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Deduplicate options by value (case-insensitive) as an extra UI safeguard
  const uniqueOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: SearchableOption[] = [];
    for (const opt of options) {
      const k = opt.value.trim().toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      list.push(opt);
    }
    return list;
  }, [options]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return uniqueOptions;
    return uniqueOptions.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
    );
  }, [uniqueOptions, query]);

  const selectedOption = useMemo(
    () => uniqueOptions.find((o) => o.value.toLowerCase() === value.trim().toLowerCase()),
    [uniqueOptions, value]
  );

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center justify-between mb-1">
        <label htmlFor={id} className="block font-bold text-slate-700">
          {label} {required && '*'}
        </label>
        {loading && (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
            <Loader2 className="w-3 h-3 animate-spin text-red-500" />
            <span>Loading...</span>
          </span>
        )}
      </div>

      <button
        id={id}
        type="button"
        disabled={disabled || loading}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full px-3 py-2 rounded-lg border text-left text-xs flex items-center justify-between gap-2 transition-colors ${
          disabled
            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
            : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white cursor-pointer'
        }`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className={`truncate ${selectedOption ? 'font-medium text-slate-900' : 'text-slate-400'}`}>
          {loading ? 'Loading options...' : selectedOption ? selectedOption.label : placeholder}
        </span>
        {loading ? (
          <Loader2 className="w-4 h-4 text-slate-400 animate-spin shrink-0" />
        ) : (
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        )}
      </button>

      {isOpen && !disabled && (
        <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 bg-slate-50 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-slate-400 hover:text-slate-600 p-0.5"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <ul role="listbox" className="max-h-48 overflow-y-auto py-1 divide-y divide-slate-50">
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-3 text-center text-[11px] text-slate-500 space-y-2">
                <p>{emptyMessage}</p>
                {onManualFallback && manualFallbackLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onManualFallback();
                    }}
                    className="inline-flex items-center px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-md transition-colors cursor-pointer"
                  >
                    {manualFallbackLabel}
                  </button>
                )}
              </li>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value.toLowerCase() === value.trim().toLowerCase();
                return (
                  <li key={opt.value}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-red-50 text-red-700 font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {opt.sublabel && (
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">{opt.sublabel}</span>
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          {filteredOptions.length > 0 && onManualFallback && manualFallbackLabel && (
            <div className="px-3 py-1.5 border-t border-slate-100 bg-slate-50/70 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onManualFallback();
                }}
                className="text-[11px] font-semibold text-red-600 hover:text-red-700 cursor-pointer"
              >
                {manualFallbackLabel}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
