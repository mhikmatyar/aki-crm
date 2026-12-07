'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { FileSpreadsheet, Loader2 } from 'lucide-react'
import {
  buildCustomerFilterQueryString,
  hasAnyActiveFilters,
  parseCustomerFilterParams,
} from '@/lib/customer-search'

export default function ExportExcelButton({ resultCount }: { resultCount?: number } = {}) {
  const [isExporting, setIsExporting] = useState(false)
  const searchParams = useSearchParams()

  const rawParams: Record<string, string> = {}
  searchParams?.forEach((value, key) => {
    rawParams[key] = value
  })
  const filters = parseCustomerFilterParams(rawParams)
  const isFiltered = hasAnyActiveFilters(filters)

  const handleExport = async () => {
    try {
      setIsExporting(true)
      const qs = buildCustomerFilterQueryString(filters)
      const exportUrl = qs ? `/api/customers/export?${qs}` : '/api/customers/export'

      const response = await fetch(exportUrl)
      if (response.status === 403) {
        alert('Hanya Owner atau Super Admin yang dapat mengekspor data customer.')
        return
      }
      if (!response.ok) {
        throw new Error('Gagal mengunduh file Excel')
      }

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const suffix = isFiltered ? '-Filtered' : ''
      a.download = `Data-Customer-Pusat-Aki${suffix}-${new Date().toISOString().split('T')[0]}.xls`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    } catch (error) {
      console.error('Export error:', error)
      alert('Gagal mengekspor data ke Excel. Silakan coba lagi.')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleExport}
      disabled={isExporting}
      className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors shadow-xs disabled:opacity-60"
      title={
        isFiltered
          ? 'Download data customer sesuai hasil filter aktif ke format Microsoft Excel'
          : 'Download seluruh data customer dan pembelian ke format Microsoft Excel'
      }
    >
      {isExporting ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Mengunduh...</span>
        </>
      ) : (
        <>
          <FileSpreadsheet className="w-4 h-4" />
          <span>
            {isFiltered
              ? typeof resultCount === 'number'
                ? `Export ${resultCount} customer`
                : 'Export Hasil Filter'
              : 'Export Excel'}
          </span>
        </>
      )}
    </button>
  )
}
