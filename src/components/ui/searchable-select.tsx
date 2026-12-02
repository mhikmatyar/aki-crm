'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SearchableSelectGroup {
  label: string
  options: string[]
}

interface SearchableSelectProps {
  id?: string
  value: string
  onChange: (value: string) => void
  groups?: SearchableSelectGroup[]
  options?: string[]
  placeholder?: string
  searchPlaceholder?: string
  emptyOptionLabel?: string
  customOptionValue?: string
  customOptionLabel?: string
  onSelectCustom?: (typedQuery: string) => void
  clearable?: boolean
  disabled?: boolean
  triggerClassName?: string
  size?: 'sm' | 'md'
}

export function SearchableSelect({
  id,
  value,
  onChange,
  groups,
  options,
  placeholder = '-- Pilih --',
  searchPlaceholder = 'Ketik untuk mencari...',
  emptyOptionLabel,
  customOptionValue = '__CUSTOM__',
  customOptionLabel,
  onSelectCustom,
  clearable = false,
  disabled = false,
  triggerClassName,
  size = 'md',
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const normalizedGroups = useMemo<SearchableSelectGroup[]>(() => {
    if (groups && groups.length > 0) return groups
    if (options && options.length > 0) return [{ label: '', options }]
    return []
  }, [groups, options])

  const filteredGroups = useMemo<SearchableSelectGroup[]>(() => {
    const q = query.trim().toLowerCase()
    if (!q) return normalizedGroups

    const next: SearchableSelectGroup[] = []
    for (const g of normalizedGroups) {
      const groupMatched = g.label.toLowerCase().includes(q)
      const matchingOptions = groupMatched
        ? g.options
        : g.options.filter((opt) => opt.toLowerCase().includes(q))
      if (matchingOptions.length > 0) {
        next.push({ label: g.label, options: matchingOptions })
      }
    }
    return next
  }, [normalizedGroups, query])

  const flatFilteredOptions = useMemo(() => {
    const list: string[] = []
    for (const g of filteredGroups) {
      for (const opt of g.options) {
        list.push(opt)
      }
    }
    return list
  }, [filteredGroups])

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIndex(0)
      const t = window.setTimeout(() => searchInputRef.current?.focus(), 10)
      return () => window.clearTimeout(t)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const displayLabel = useMemo(() => {
    if (!value) return placeholder
    if (customOptionLabel && value === customOptionValue) return customOptionLabel
    return value
  }, [value, placeholder, customOptionLabel, customOptionValue])

  const handleSelectOption = (nextVal: string) => {
    onChange(nextVal)
    setOpen(false)
  }

  const handleSelectCustomOption = () => {
    const typed = query.trim()
    if (onSelectCustom) {
      onSelectCustom(typed)
    } else {
      onChange(customOptionValue)
    }
    setOpen(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) =>
        flatFilteredOptions.length === 0 ? 0 : Math.min(prev + 1, flatFilteredOptions.length - 1)
      )
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => Math.max(prev - 1, 0))
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      const picked = flatFilteredOptions[activeIndex]
      if (picked !== undefined) {
        handleSelectOption(picked)
      } else if (customOptionLabel) {
        handleSelectCustomOption()
      }
    }
  }

  const hasValue = Boolean(value)
  const textSizeClass = size === 'sm' ? 'text-xs py-1.5 px-2.5' : 'text-sm py-2 px-3'

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="listbox"
          className={cn(
            'w-full flex items-center justify-between gap-2 text-left border border-gray-300 rounded-lg bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-60 disabled:cursor-not-allowed',
            textSizeClass,
            hasValue ? 'text-gray-900' : 'text-gray-500',
            triggerClassName
          )}
        >
          <span className="truncate">{displayLabel}</span>
          <span className="flex items-center gap-1 shrink-0 text-gray-400">
            {clearable && hasValue && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Hapus pilihan"
                onClick={(e) => {
                  e.stopPropagation()
                  onChange('')
                }}
                className="p-0.5 rounded hover:bg-gray-100 hover:text-gray-700"
              >
                <X size={size === 'sm' ? 12 : 14} />
              </span>
            )}
            <ChevronDown size={size === 'sm' ? 14 : 16} className={cn(open && 'rotate-180 transition-transform')} />
          </span>
        </button>
      </div>

      {open && (
        <div
          className="absolute left-0 right-0 mt-1 z-50 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden"
          onKeyDown={handleKeyDown}
        >
          {/* Search Input */}
          <div className="p-2 border-b border-gray-100 bg-gray-50/70">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 w-3.5 h-3.5" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setActiveIndex(0)
                }}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 text-xs border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('')
                    searchInputRef.current?.focus()
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label="Bersihkan pencarian"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          {/* Options List */}
          <div className="max-h-60 overflow-y-auto py-1" role="listbox">
            {emptyOptionLabel && !query.trim() && (
              <button
                type="button"
                onClick={() => handleSelectOption('')}
                className={cn(
                  'w-full flex items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-blue-50 transition-colors',
                  !value ? 'bg-blue-50/70 text-blue-700 font-medium' : 'text-gray-600'
                )}
              >
                <span>{emptyOptionLabel}</span>
                {!value && <Check size={13} />}
              </button>
            )}

            {filteredGroups.length === 0 ? (
              <div className="px-3 py-3 text-xs text-gray-400 text-center">
                Tidak ada hasil untuk &ldquo;{query.trim()}&rdquo;
              </div>
            ) : (
              filteredGroups.map((group, gIdx) => (
                <div key={`${group.label}-${gIdx}`}>
                  {group.label && (
                    <div className="px-3 py-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wider bg-gray-50/60 sticky top-0">
                      {group.label}
                    </div>
                  )}
                  {group.options.map((opt) => {
                    const isSelected = value.toLowerCase() === opt.toLowerCase()
                    const flatIdx = flatFilteredOptions.indexOf(opt)
                    const isFocused = flatIdx === activeIndex
                    return (
                      <button
                        key={`${group.label}:${opt}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => flatIdx >= 0 && setActiveIndex(flatIdx)}
                        onClick={() => handleSelectOption(opt)}
                        className={cn(
                          'w-full flex items-center justify-between px-3 py-1.5 text-left text-xs transition-colors',
                          isSelected
                            ? 'bg-blue-50 text-blue-700 font-medium'
                            : isFocused
                            ? 'bg-gray-100 text-gray-900'
                            : 'text-gray-700 hover:bg-gray-50'
                        )}
                      >
                        <span className="truncate">{opt}</span>
                        {isSelected && <Check size={13} className="shrink-0 text-blue-600" />}
                      </button>
                    )
                  })}
                </div>
              ))
            )}
          </div>

          {/* Pinned Custom / Manual Entry Footer */}
          {customOptionLabel && (
            <div className="border-t border-gray-100 bg-gray-50/80 p-1">
              <button
                type="button"
                onClick={handleSelectCustomOption}
                className={cn(
                  'w-full flex items-center gap-1.5 px-2.5 py-1.5 text-left text-xs rounded font-medium transition-colors',
                  value === customOptionValue
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-blue-600 hover:bg-blue-50'
                )}
              >
                <span className="truncate">
                  {query.trim()
                    ? `➕ Input manual "${query.trim()}"`
                    : customOptionLabel}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

