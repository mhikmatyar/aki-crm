import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import CustomerProfileList from '@/components/customers/CustomerProfileList'
import CustomerFilterBar from '@/components/customers/CustomerFilterBar'
import ExportExcelButton from '@/components/customers/ExportExcelButton'
import {
  getCustomerFilterOptions,
  parseCustomerFilterParams,
  searchCustomersPaged,
} from '@/lib/customer-search'

export const dynamic = 'force-dynamic'

interface PageProps {
  searchParams: Record<string, string | string[] | undefined>
}

export default async function CustomersPage({ searchParams }: PageProps) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: currentProfile } = user
    ? await supabase.from('user_profiles').select('role').eq('id', user.id).single()
    : { data: null }
  const canExport = ['super_admin', 'owner'].includes(currentProfile?.role)

  const parsedPage = parseInt(
    typeof searchParams.page === 'string' ? searchParams.page : '1',
    10
  )
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1
  const pageSize = 20

  const filters = parseCustomerFilterParams(searchParams)

  const [filterOptions, searchResult, allCountResult] = await Promise.all([
    getCustomerFilterOptions(supabase),
    searchCustomersPaged(supabase, filters, page, pageSize),
    supabase.from('customer_profiles').select('id', { count: 'exact', head: true }),
  ])

  const { customers, totalCount, error: searchError } = searchResult
  const totalAllCustomers = allCountResult.count ?? totalCount

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Database Customer</h1>
          <p className="text-gray-500 text-sm mt-1">Total {totalAllCustomers} customer</p>
        </div>
        <div className="flex items-center gap-2.5">
          {canExport && <ExportExcelButton resultCount={totalCount} />}
          <Link
            href="/customers/new"
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors shadow-xs"
          >
            <Plus size={16} />
            Tambah Customer
          </Link>
        </div>
      </div>

      <CustomerFilterBar filters={filters} options={filterOptions} resultCount={totalCount} />

      {searchError && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          Gagal memuat data customer. Pastikan migration 009–012 sudah dijalankan di Supabase.
        </div>
      )}

      <CustomerProfileList
        customers={customers}
        totalCount={totalCount}
        currentPage={page}
        pageSize={pageSize}
        currentUserId={user?.id || ''}
      />
    </div>
  )
}
