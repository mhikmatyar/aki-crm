import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import CustomerForm from '@/components/customers/CustomerForm'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'

export default async function NewCustomerPage({
  searchParams,
}: {
  searchParams: { telp?: string; repeat?: string }
}) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Opened with "Tambah Transaksi" from a customer's detail page
  const isRepeat = searchParams.repeat === '1' && !!searchParams.telp

  return (
    <div className="max-w-6xl">
      <div className="mb-6">
        <Link
          href="/customers"
          className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-3"
        >
          <ChevronLeft size={16} />
          Kembali ke Database Customer
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">{isRepeat ? 'Tambah Transaksi' : 'Tambah Customer Baru'}</h1>
        <p className="text-gray-500 text-sm mt-1">
          {isRepeat
            ? 'Pembelian aki untuk customer yang sudah terdaftar. Satu kali simpan menjadi satu invoice.'
            : 'Buat customer, kendaraan, dan pembelian aki dalam satu alur. Satu kali simpan menjadi satu invoice.'}
        </p>
      </div>

      <CustomerForm
        userId={user.id}
        initialPhone={typeof searchParams.telp === 'string' ? searchParams.telp.slice(0, 30) : ''}
        autoUseExisting={searchParams.repeat === '1'}
      />
    </div>
  )
}
