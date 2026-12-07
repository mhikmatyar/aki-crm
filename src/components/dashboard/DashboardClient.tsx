'use client'

import { useState, useEffect, useMemo } from 'react'
import { Users, Bell, AlertTriangle, CheckCircle2, MessageCircle, RefreshCw, SlidersHorizontal, ChevronDown, ChevronUp, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import WAModal from '@/components/customers/WAModal'
import Pagination from '@/components/ui/Pagination'
import { createClient } from '@/lib/supabase/client'
import { VEHICLE_BRAND_GROUPS } from '@/lib/types'
import {
  dedupeCaseInsensitive,
  matchesAgeFilter,
  matchesWarrantyFilter,
  PURCHASE_DATE_RANGE_OPTIONS,
  resolvePurchaseDateBounds,
  formatFilterDate,
} from '@/lib/customer-search'
import { mergeVehicleModelGroups, type VehicleBrandModelGroup } from '@/lib/vehicle-models'
import { SearchableSelect, type SearchableSelectGroup } from '@/components/ui/searchable-select'

interface DashboardStats {
  totalCustomers: number
  totalVehicles: number
  remindersDue: number
  remindersOverdue: number
  remindersWaiting: number
  remindersDone: number
  totalTracked: number
}

interface ReminderItem {
  purchaseId: string
  customerId: string
  customerName: string
  nomorTelp: string
  catatanCustomer: string | null
  isAgen: boolean
  vehicleId: string
  platNomor: string | null
  jenisMobil: string
  merekMobil: string
  merekAki: string
  tipeAki: string
  hargaBeli: number
  tanggalPembelian: string
  durasiGaransiBulan: number
  tukarTambah: boolean
  cabangRaw: string
  cabangNama: string
  ageDays: number
  ageMonths: number
  milestone: number
  status: 'due' | 'overdue' | 'done'
  statusText: string
  statusColor: string
  followupState: 'pending' | 'followup_1' | 'followup_2' | 'responded'
}

interface DashboardClientProps {
  currentUserId: string
}

export function DashboardClient({ currentUserId }: DashboardClientProps) {
  const [purchases, setPurchases] = useState<any[]>([])
  const [reminders, setReminders] = useState<ReminderItem[]>([])
  const [stats, setStats] = useState<DashboardStats>({
    totalCustomers: 0,
    totalVehicles: 0,
    remindersDue: 0,
    remindersOverdue: 0,
    remindersWaiting: 0,
    remindersDone: 0,
    totalTracked: 0,
  })
  
  // Filters
  const [milestoneFilter, setMilestoneFilter] = useState<'all' | '12' | '18' | '24'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'waiting' | 'done'>('all')
  const [scheduleFilter, setScheduleFilter] = useState<'all' | 'due' | 'overdue'>('all')
  const [ageFilter, setAgeFilter] = useState<'all' | '<3' | '3-6' | '6-12' | '12-18' | '>18'>('all')
  const [brandFilter, setBrandFilter] = useState('')
  const [modelFilter, setModelFilter] = useState('')
  const [modelCatalog, setModelCatalog] = useState<{
    groups: VehicleBrandModelGroup[]
    customBrands: string[]
  }>(() => {
    const def = mergeVehicleModelGroups([])
    return { groups: def.groups, customBrands: def.customBrands }
  })
  const [branchFilter, setBranchFilter] = useState('')
  const [customerTypeFilter, setCustomerTypeFilter] = useState<'all' | 'agen' | 'regular'>('all')
  const [warrantyFilter, setWarrantyFilter] = useState<'all' | 'valid' | 'expiring' | 'expired'>('all')
  const [warrantyMonthsFilter, setWarrantyMonthsFilter] = useState('')
  const [batteryBrandFilter, setBatteryBrandFilter] = useState('')
  const [batteryTypeFilter, setBatteryTypeFilter] = useState('')
  const [tradeInFilter, setTradeInFilter] = useState<'all' | 'yes' | 'no'>('all')
  const [dateRangeFilter, setDateRangeFilter] = useState('all')
  const [dateFromFilter, setDateFromFilter] = useState('')
  const [dateToFilter, setDateToFilter] = useState('')
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  
  useEffect(() => {
    setCurrentPage(1)
  }, [
    searchTerm,
    milestoneFilter,
    statusFilter,
    scheduleFilter,
    ageFilter,
    brandFilter,
    modelFilter,
    branchFilter,
    customerTypeFilter,
    warrantyFilter,
    warrantyMonthsFilter,
    batteryBrandFilter,
    batteryTypeFilter,
    tradeInFilter,
    dateRangeFilter,
    dateFromFilter,
    dateToFilter,
  ])
  
  // WA Modal state
  const [activeWaModal, setActiveWaModal] = useState<{
    purchaseId: string
    customer: {
      id: string
      nama: string
      nomor_telp: string
      jenis_mobil: string
      tanggal_pembelian: string
    }
    milestone: number
    tahap: number
  } | null>(null)

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true)
      const res = await fetch('/api/vehicle-purchases')
      const purchasesData = await res.json()
      setPurchases(purchasesData || [])
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchDashboardData()
    fetch('/api/vehicle-models')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.groups)) {
          setModelCatalog({ groups: data.groups, customBrands: data.customBrands || [] })
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (purchases.length === 0) return

    const now = new Date()
    const reminderMilestones = [12, 18, 24]
    const reminderItems: ReminderItem[] = []
    
    const uniqueCustomers = new Set<string>()
    const uniqueVehicles = new Set<string>()

    purchases.forEach((purchase: any) => {
      const customerProfile = purchase.vehicle?.customer_profile
      const vehicle = purchase.vehicle
      
      if (!customerProfile || !vehicle) return

      uniqueCustomers.add(customerProfile.id)
      uniqueVehicles.add(vehicle.id)

      const purchaseDate = new Date(purchase.tanggal_pembelian)
      const d1 = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      const d2 = new Date(purchaseDate.getFullYear(), purchaseDate.getMonth(), purchaseDate.getDate())
      const ageDays = Math.max(0, Math.floor((d1.getTime() - d2.getTime()) / (1000 * 60 * 60 * 24)))
      
      const ageMonths = (now.getFullYear() - purchaseDate.getFullYear()) * 12 + 
                        (now.getMonth() - purchaseDate.getMonth())

      let activeMilestone = null
      let activeStatus: 'due' | 'overdue' | 'done' | null = null
      let activeStatusText = ''
      let activeStatusColor = ''
      let followupState: 'pending' | 'followup_1' | 'followup_2' | 'responded' = 'pending'

      for (const milestone of reminderMilestones) {
        const targetDate = new Date(purchaseDate)
        targetDate.setMonth(targetDate.getMonth() + milestone)
        
        const windowStart = new Date(targetDate)
        windowStart.setDate(windowStart.getDate() - 14)

        if (now >= windowStart) {
          const milestoneLogs = purchase.wa_logs?.filter((log: any) => log.durasi_saat_kirim === milestone) || []
          const hasResponded = milestoneLogs.some((log: any) => log.pesan_dikirim?.startsWith('[ADA RESPON]'))
          const diffTime = now.getTime() - targetDate.getTime()
          const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))

          activeMilestone = milestone
          if (hasResponded) {
            followupState = 'responded'
            activeStatus = 'done'
            activeStatusText = `Selesai (Ada Respon) - ${milestone} Bln`
            activeStatusColor = 'bg-green-50 text-green-700 border-green-200 hover:bg-green-50'
          } else if (milestoneLogs.length >= 2) {
            followupState = 'followup_2'
            activeStatus = 'done'
            activeStatusText = `Follow-Up 2 Sent - ${milestone} Bln`
            activeStatusColor = 'bg-red-50 text-red-700 border-red-200 hover:bg-red-50 font-semibold'
          } else if (milestoneLogs.length === 1) {
            followupState = 'followup_1'
            activeStatus = 'done'
            activeStatusText = `Follow-Up 1 Sent - ${milestone} Bln`
            activeStatusColor = 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-50'
          } else {
            followupState = 'pending'
            if (diffDays > 14) {
              activeStatus = 'overdue'
              activeStatusText = `Terlewat ${milestone} Bln (${diffDays} hari)`
              activeStatusColor = 'bg-red-50 text-red-700 border-red-200 hover:bg-red-50'
            } else {
              activeStatus = 'due'
              const daysText = diffDays < 0 ? `dalam ${Math.abs(diffDays)} hari` : `${diffDays} hari lalu`
              activeStatusText = `Remind ${milestone} Bln (${daysText})`
              activeStatusColor = 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-50'
            }
          }
        }
      }

      if (activeMilestone !== null && activeStatus !== null) {
        reminderItems.push({
          purchaseId: purchase.id,
          customerId: customerProfile.id,
          customerName: customerProfile.nama,
          nomorTelp: customerProfile.nomor_telp,
          catatanCustomer: customerProfile.catatan_umum,
          isAgen: customerProfile.is_agen,
          vehicleId: vehicle.id,
          platNomor: vehicle.plat_nomor,
          jenisMobil: vehicle.jenis_mobil,
          merekMobil: vehicle.merek_mobil || '',
          merekAki: purchase.merek_aki,
          tipeAki: purchase.tipe_aki,
          hargaBeli: purchase.harga_beli,
          tanggalPembelian: purchase.tanggal_pembelian,
          durasiGaransiBulan: purchase.durasi_garansi_bulan || 0,
          tukarTambah: purchase.tukar_tambah,
          cabangRaw: (purchase.lokasi_cabang || '').trim(),
          cabangNama: purchase.lokasi_cabang || 'Pusat',
          ageDays,
          ageMonths,
          milestone: activeMilestone,
          status: activeStatus,
          statusText: activeStatusText,
          statusColor: activeStatusColor,
          followupState,
        })
      }
    })

    const statsObj = {
      totalCustomers: uniqueCustomers.size,
      totalVehicles: uniqueVehicles.size,
      remindersDue: reminderItems.filter(item => item.status === 'due' && item.followupState === 'pending').length,
      remindersOverdue: reminderItems.filter(item => item.status === 'overdue' && item.followupState === 'pending').length,
      remindersWaiting: reminderItems.filter(item => ['followup_1', 'followup_2'].includes(item.followupState)).length,
      remindersDone: reminderItems.filter(item => item.followupState === 'responded').length,
      totalTracked: reminderItems.length,
    }

    setStats(statsObj)
    setReminders(reminderItems)
  }, [purchases])

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount || 0)
  }

  const handleMarkResponded = async (item: ReminderItem) => {
    if (!confirm(`Tandai follow-up untuk ${item.customerName} pada milestone ${item.milestone} bulan sebagai "Ada Respon" (Selesai)?`)) {
      return
    }
    
    try {
      const supabase = createClient()
      const { error } = await supabase.from('wa_logs').insert({
        customer_id: null,
        customer_profile_id: item.customerId,
        nama_customer: item.customerName,
        nomor_telp: item.nomorTelp,
        jenis_mobil: item.jenisMobil,
        tanggal_pembelian: item.tanggalPembelian,
        durasi_saat_kirim: item.milestone,
        pesan_dikirim: `[ADA RESPON] Customer merespon follow-up milestone ${item.milestone} bulan`,
        dikirim_oleh: currentUserId,
        vehicle_purchase_id: item.purchaseId,
        waktu_kirim: new Date().toISOString(),
      })
      
      if (error) throw error
      fetchDashboardData()
    } catch (err) {
      console.error('Failed to mark as responded:', err)
      alert('Gagal menandai respon. Silakan coba lagi.')
    }
  }

  const filterOptions = useMemo(() => {
    const predefinedUpper = new Set(
      VEHICLE_BRAND_GROUPS.flatMap((g) => g.brands.map((b) => b.toUpperCase()))
    )
    const allBrands = dedupeCaseInsensitive(
      [...reminders.map((r) => r.merekMobil), ...modelCatalog.customBrands],
      true
    )
    const customBrands = allBrands.filter((b) => !predefinedUpper.has(b.toUpperCase()))
    const brandGroups: SearchableSelectGroup[] = VEHICLE_BRAND_GROUPS.map((g) => ({
      label: g.group,
      options: [...g.brands],
    }))
    if (customBrands.length > 0) {
      brandGroups.push({ label: 'Merek Custom Lainnya', options: customBrands })
    }
    const visibleModelGroups: SearchableSelectGroup[] = (
      brandFilter
        ? modelCatalog.groups.filter((g) => g.brand.toUpperCase() === brandFilter.toUpperCase())
        : modelCatalog.groups
    ).map((g) => ({ label: g.brand, options: g.models }))
    const branches = dedupeCaseInsensitive(reminders.map((r) => r.cabangRaw))
    const batteryBrands = dedupeCaseInsensitive(reminders.map((r) => r.merekAki), true)
    const batteryTypes = dedupeCaseInsensitive(reminders.map((r) => r.tipeAki), true)
    const warrantyMonthsList = Array.from(
      new Set(reminders.map((r) => r.durasiGaransiBulan).filter((n) => n > 0))
    ).sort((a, b) => a - b)

    return {
      customBrands,
      brandGroups,
      visibleModelGroups,
      branches,
      batteryBrands,
      batteryTypes,
      warrantyMonthsList,
    }
  }, [reminders, modelCatalog, brandFilter])

  const nowForFilter = new Date()
  const resolvedDateBounds = resolvePurchaseDateBounds(
    dateRangeFilter,
    dateFromFilter,
    dateToFilter,
    nowForFilter
  )
  const isDateActive = Boolean(resolvedDateBounds.from || resolvedDateBounds.to)

  const activeAdvancedCount = [
    ageFilter !== 'all',
    brandFilter !== '',
    modelFilter !== '',
    branchFilter !== '',
    customerTypeFilter !== 'all',
    warrantyFilter !== 'all',
    warrantyMonthsFilter !== '',
    batteryBrandFilter !== '',
    batteryTypeFilter !== '',
    tradeInFilter !== 'all',
    isDateActive,
  ].filter(Boolean).length

  const anyFilterActive =
    searchTerm !== '' ||
    milestoneFilter !== 'all' ||
    statusFilter !== 'all' ||
    scheduleFilter !== 'all' ||
    activeAdvancedCount > 0

  const resetAllFilters = () => {
    setSearchTerm('')
    setMilestoneFilter('all')
    setStatusFilter('all')
    setScheduleFilter('all')
    setAgeFilter('all')
    setBrandFilter('')
    setModelFilter('')
    setBranchFilter('')
    setCustomerTypeFilter('all')
    setWarrantyFilter('all')
    setWarrantyMonthsFilter('')
    setBatteryBrandFilter('')
    setBatteryTypeFilter('')
    setTradeInFilter('all')
    setDateRangeFilter('all')
    setDateFromFilter('')
    setDateToFilter('')
  }

  const handleDashboardBrandChange = (nextBrand: string) => {
    setBrandFilter(nextBrand)
    if (nextBrand && modelFilter) {
      const nextGroup = modelCatalog.groups.find(
        (g) => g.brand.toUpperCase() === nextBrand.toUpperCase()
      )
      const keepModel = nextGroup?.models.some(
        (m) => m.toUpperCase() === modelFilter.toUpperCase()
      )
      if (!keepModel) setModelFilter('')
    }
  }

  const filteredReminders = reminders.filter(item => {
    const q = searchTerm.toLowerCase()
    const matchesSearch = searchTerm === '' || 
      item.customerName.toLowerCase().includes(q) ||
      item.nomorTelp.includes(searchTerm) ||
      (item.platNomor && item.platNomor.toLowerCase().includes(q)) ||
      item.jenisMobil.toLowerCase().includes(q) ||
      item.merekMobil.toLowerCase().includes(q) ||
      item.merekAki.toLowerCase().includes(q) ||
      item.tipeAki.toLowerCase().includes(q)
      
    const matchesMilestone = milestoneFilter === 'all' || item.milestone === Number(milestoneFilter)
    
    let matchesStatus = true
    if (statusFilter === 'pending') {
      matchesStatus = item.followupState === 'pending'
    } else if (statusFilter === 'waiting') {
      matchesStatus = ['followup_1', 'followup_2'].includes(item.followupState)
    } else if (statusFilter === 'done') {
      matchesStatus = item.followupState === 'responded'
    }
      
    const matchesSchedule = scheduleFilter === 'all' || item.status === scheduleFilter
    const matchesAge = matchesAgeFilter(item.tanggalPembelian, ageFilter, nowForFilter)
    const matchesBrand = !brandFilter || item.merekMobil.trim().toLowerCase() === brandFilter.toLowerCase()
    const matchesModel = !modelFilter || item.jenisMobil.toLowerCase().includes(modelFilter.toLowerCase())
    const matchesBranch = !branchFilter || item.cabangRaw.toLowerCase() === branchFilter.toLowerCase()
    const matchesCustomerType =
      customerTypeFilter === 'all' ||
      (customerTypeFilter === 'agen' && item.isAgen === true) ||
      (customerTypeFilter === 'regular' && Boolean(item.isAgen) === false)
    const matchesWarranty = matchesWarrantyFilter(
      item.tanggalPembelian,
      item.durasiGaransiBulan,
      warrantyFilter,
      nowForFilter
    )
    const matchesWarrantyMonths =
      !warrantyMonthsFilter || item.durasiGaransiBulan === Number(warrantyMonthsFilter)
    const matchesBatteryBrand =
      !batteryBrandFilter || item.merekAki.trim().toLowerCase() === batteryBrandFilter.toLowerCase()
    const matchesBatteryType =
      !batteryTypeFilter || item.tipeAki.trim().toLowerCase() === batteryTypeFilter.toLowerCase()
    const matchesTradeIn =
      tradeInFilter === 'all' ||
      (tradeInFilter === 'yes' && item.tukarTambah === true) ||
      (tradeInFilter === 'no' && Boolean(item.tukarTambah) === false)
    let matchesDateRange = true
    if (isDateActive) {
      const pDate = (item.tanggalPembelian || '').slice(0, 10)
      matchesDateRange =
        Boolean(pDate) &&
        (!resolvedDateBounds.from || pDate >= resolvedDateBounds.from) &&
        (!resolvedDateBounds.to || pDate <= resolvedDateBounds.to)
    }

    return (
      matchesSearch &&
      matchesMilestone &&
      matchesStatus &&
      matchesSchedule &&
      matchesAge &&
      matchesBrand &&
      matchesModel &&
      matchesBranch &&
      matchesCustomerType &&
      matchesWarranty &&
      matchesWarrantyMonths &&
      matchesBatteryBrand &&
      matchesBatteryType &&
      matchesTradeIn &&
      matchesDateRange
    )
  })

  const sortedReminders = [...filteredReminders].sort((a, b) => {
    const statusPriority = { overdue: 1, due: 2, done: 3 }
    if (statusPriority[a.status] !== statusPriority[b.status]) {
      return statusPriority[a.status] - statusPriority[b.status]
    }
    return b.ageDays - a.ageDays
  })

  const PAGE_SIZE = 20
  const totalPages = Math.ceil(sortedReminders.length / PAGE_SIZE) || 1
  const paginatedReminders = sortedReminders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Follow-Up</h1>
          <p className="text-gray-500 text-sm mt-1">Memuat data follow-up...</p>
        </div>

        {/* Skeleton Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="bg-white border-gray-200">
              <CardContent className="p-4 flex items-center justify-between">
                <div className="space-y-2">
                  <div className="h-3 w-20 bg-gray-200 rounded animate-pulse" />
                  <div className="h-7 w-12 bg-gray-200 rounded animate-pulse" />
                </div>
                <div className="w-10 h-10 bg-gray-100 rounded-lg animate-pulse" />
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Skeleton Table */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <div className="h-8 bg-gray-100 rounded w-1/3 animate-pulse" />
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="h-12 bg-gray-50 rounded animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard Follow-Up</h1>
        <p className="text-gray-500 text-sm mt-1">
          Pusat Kontrol CS untuk remind jadwal pengecekan aki customer (12, 18, 24 bulan)
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="bg-white border-gray-200">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500 font-medium">Jadwal Remind</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{stats.remindersDue}</p>
            </div>
            <div className="bg-amber-50 p-2.5 rounded-lg">
              <Bell className="w-5 h-5 text-amber-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-gray-200">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500 font-medium">Terlewat (Overdue)</p>
              <p className="text-2xl font-bold text-red-600 mt-1">{stats.remindersOverdue}</p>
            </div>
            <div className="bg-red-50 p-2.5 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-red-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-gray-200">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500 font-medium">Menunggu Respon</p>
              <p className="text-2xl font-bold text-purple-600 mt-1">{stats.remindersWaiting}</p>
            </div>
            <div className="bg-purple-50 p-2.5 rounded-lg">
              <RefreshCw className="w-5 h-5 text-purple-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-gray-200">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500 font-medium">Selesai (Ada Respon)</p>
              <p className="text-2xl font-bold text-green-600 mt-1">{stats.remindersDone}</p>
            </div>
            <div className="bg-green-50 p-2.5 rounded-lg">
              <CheckCircle2 className="w-5 h-5 text-green-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-gray-200">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500 font-medium">Total Customer</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{stats.totalCustomers}</p>
            </div>
            <div className="bg-red-50 p-2.5 rounded-lg">
              <Users className="w-5 h-5 text-red-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main List Workspace */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
        {/* Filter Toolbar */}
        <div className="p-4 border-b border-gray-100 space-y-3 bg-gray-50/50 rounded-t-xl">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex-1 max-w-md">
              <input
                type="text"
                placeholder="Cari nama, plat, mobil, nomor telp, aki..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Milestone Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-gray-500 font-medium whitespace-nowrap">Milestone:</span>
                <Select
                  value={milestoneFilter}
                  onChange={(e) => setMilestoneFilter(e.target.value as any)}
                  className="w-32 py-1 text-xs"
                >
                  <option value="all">Semua</option>
                  <option value="12">12 Bulan</option>
                  <option value="18">18 Bulan</option>
                  <option value="24">24 Bulan</option>
                </Select>
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-gray-500 font-medium whitespace-nowrap">Status:</span>
                <Select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="w-38 py-1 text-xs"
                >
                  <option value="all">Semua Status</option>
                  <option value="pending">Belum Remind</option>
                  <option value="waiting">Menunggu Respon</option>
                  <option value="done">Selesai (Ada Respon)</option>
                </Select>
              </div>

              {/* Schedule Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-gray-500 font-medium whitespace-nowrap">Jadwal:</span>
                <Select
                  value={scheduleFilter}
                  onChange={(e) => setScheduleFilter(e.target.value as any)}
                  className="w-36 py-1 text-xs"
                >
                  <option value="all">Semua Jadwal</option>
                  <option value="due">Jadwal Remind</option>
                  <option value="overdue">Terlewat</option>
                </Select>
              </div>

              {/* Toggle Filter Lanjutan */}
              <button
                type="button"
                onClick={() => setShowAdvancedFilters((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border font-medium transition-colors ${
                  showAdvancedFilters || activeAdvancedCount > 0
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                <SlidersHorizontal size={14} />
                <span>Filter</span>
                {activeAdvancedCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 text-[10px] font-semibold rounded-full bg-blue-600 text-white">
                    {activeAdvancedCount}
                  </span>
                )}
                {showAdvancedFilters ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>

              {anyFilterActive && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 bg-white text-gray-600 font-medium hover:bg-gray-50 transition-colors"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Panel Filter Lanjutan (2x5) */}
          {showAdvancedFilters && (
            <div className="pt-3 border-t border-gray-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Usia Pembelian</label>
                <Select
                  value={ageFilter}
                  onChange={(e) => setAgeFilter(e.target.value as any)}
                  className="w-full py-1.5 text-xs"
                >
                  <option value="all">Semua Usia</option>
                  <option value="<3">Kurang dari 3 bulan (&lt;3 bln)</option>
                  <option value="3-6">3 - 6 bulan</option>
                  <option value="6-12">6 - 12 bulan</option>
                  <option value="12-18">12 - 18 bulan</option>
                  <option value=">18">Lebih dari 18 bulan (&gt;18 bln)</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Merek Kendaraan</label>
                <SearchableSelect
                  size="sm"
                  value={brandFilter}
                  onChange={handleDashboardBrandChange}
                  groups={filterOptions.brandGroups}
                  placeholder="Semua Merek"
                  emptyOptionLabel="Semua Merek"
                  searchPlaceholder="Cari merek..."
                  clearable
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Model / Jenis Kendaraan</label>
                <SearchableSelect
                  size="sm"
                  value={modelFilter}
                  onChange={setModelFilter}
                  groups={filterOptions.visibleModelGroups}
                  placeholder={brandFilter ? `Semua Model ${brandFilter}` : 'Semua Model'}
                  emptyOptionLabel={brandFilter ? `Semua Model ${brandFilter}` : 'Semua Model'}
                  searchPlaceholder="Cari model..."
                  clearable
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Cabang Pembelian</label>
                <Select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="w-full py-1.5 text-xs"
                >
                  <option value="">Semua Cabang</option>
                  {filterOptions.branches.map((branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Tipe Customer</label>
                <Select
                  value={customerTypeFilter}
                  onChange={(e) => setCustomerTypeFilter(e.target.value as any)}
                  className="w-full py-1.5 text-xs"
                >
                  <option value="all">Semua Tipe</option>
                  <option value="agen">Agen / Dealer</option>
                  <option value="regular">Regular</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Status Garansi</label>
                <Select
                  value={warrantyFilter}
                  onChange={(e) => setWarrantyFilter(e.target.value as any)}
                  className="w-full py-1.5 text-xs"
                >
                  <option value="all">Semua Status Garansi</option>
                  <option value="valid">Garansi Valid (Aktif)</option>
                  <option value="expiring">Akan Habis (≤ 30 hari)</option>
                  <option value="expired">Garansi Expired</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Durasi / Usia Garansi</label>
                <Select
                  value={warrantyMonthsFilter}
                  onChange={(e) => setWarrantyMonthsFilter(e.target.value)}
                  className="w-full py-1.5 text-xs"
                >
                  <option value="">Semua Durasi</option>
                  {filterOptions.warrantyMonthsList.map((m) => (
                    <option key={m} value={String(m)}>
                      {m} Bulan
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Merek Aki</label>
                <SearchableSelect
                  size="sm"
                  value={batteryBrandFilter}
                  onChange={setBatteryBrandFilter}
                  options={filterOptions.batteryBrands}
                  placeholder="Semua Merek Aki"
                  emptyOptionLabel="Semua Merek Aki"
                  searchPlaceholder="Cari merek aki..."
                  clearable
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Tipe Aki</label>
                <SearchableSelect
                  size="sm"
                  value={batteryTypeFilter}
                  onChange={setBatteryTypeFilter}
                  options={filterOptions.batteryTypes}
                  placeholder="Semua Tipe Aki"
                  emptyOptionLabel="Semua Tipe Aki"
                  searchPlaceholder="Cari tipe aki..."
                  clearable
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Tukar Tambah</label>
                <Select
                  value={tradeInFilter}
                  onChange={(e) => setTradeInFilter(e.target.value as any)}
                  className="w-full py-1.5 text-xs"
                >
                  <option value="all">Semua Transaksi</option>
                  <option value="yes">Ya (Tukar Tambah)</option>
                  <option value="no">Tidak (Non Tukar Tambah)</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Periode Penjualan</label>
                <Select
                  value={dateRangeFilter}
                  onChange={(e) => {
                    const next = e.target.value
                    setDateRangeFilter(next)
                    if (next !== 'custom') {
                      setDateFromFilter('')
                      setDateToFilter('')
                    }
                  }}
                  className="w-full py-1.5 text-xs"
                >
                  {PURCHASE_DATE_RANGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>

              {dateRangeFilter === 'custom' && (
                <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-end gap-3 bg-white p-2.5 rounded-lg border border-gray-200">
                  <div>
                    <label htmlFor="dashboard-date-from" className="block text-xs font-medium text-gray-600 mb-1">Dari Tanggal</label>
                    <input
                      id="dashboard-date-from"
                      type="date"
                      value={dateFromFilter}
                      onChange={(e) => setDateFromFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="dashboard-date-to" className="block text-xs font-medium text-gray-600 mb-1">Sampai Tanggal</label>
                    <input
                      id="dashboard-date-to"
                      type="date"
                      value={dateToFilter}
                      onChange={(e) => setDateToFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Chip Filter Aktif */}
          {activeAdvancedCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs text-gray-500">Filter aktif:</span>
              {ageFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setAgeFilter('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>Usia Beli: {ageFilter} bln</span>
                  <X size={12} />
                </button>
              )}
              {brandFilter && (
                <button
                  type="button"
                  onClick={() => setBrandFilter('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>Merek Mobil: {brandFilter}</span>
                  <X size={12} />
                </button>
              )}
              {modelFilter && (
                <button
                  type="button"
                  onClick={() => setModelFilter('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>Model Mobil: {modelFilter}</span>
                  <X size={12} />
                </button>
              )}
              {branchFilter && (
                <button
                  type="button"
                  onClick={() => setBranchFilter('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>Cabang: {branchFilter}</span>
                  <X size={12} />
                </button>
              )}
              {customerTypeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setCustomerTypeFilter('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>Tipe: {customerTypeFilter === 'agen' ? 'Agen / Dealer' : 'Regular'}</span>
                  <X size={12} />
                </button>
              )}
              {warrantyFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setWarrantyFilter('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>
                    Garansi:{' '}
                    {warrantyFilter === 'valid'
                      ? 'Valid'
                      : warrantyFilter === 'expiring'
                      ? 'Akan Habis (≤30h)'
                      : 'Expired'}
                  </span>
                  <X size={12} />
                </button>
              )}
              {warrantyMonthsFilter && (
                <button
                  type="button"
                  onClick={() => setWarrantyMonthsFilter('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>Durasi Garansi: {warrantyMonthsFilter} bln</span>
                  <X size={12} />
                </button>
              )}
              {batteryBrandFilter && (
                <button
                  type="button"
                  onClick={() => setBatteryBrandFilter('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>Merek Aki: {batteryBrandFilter}</span>
                  <X size={12} />
                </button>
              )}
              {batteryTypeFilter && (
                <button
                  type="button"
                  onClick={() => setBatteryTypeFilter('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>Tipe Aki: {batteryTypeFilter}</span>
                  <X size={12} />
                </button>
              )}
              {tradeInFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setTradeInFilter('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>Tukar Tambah: {tradeInFilter === 'yes' ? 'Ya' : 'Tidak'}</span>
                  <X size={12} />
                </button>
              )}
              {isDateActive && (
                <button
                  type="button"
                  onClick={() => {
                    setDateRangeFilter('all')
                    setDateFromFilter('')
                    setDateToFilter('')
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  <span>
                    Penjualan:{' '}
                    {dateRangeFilter !== 'custom'
                      ? PURCHASE_DATE_RANGE_OPTIONS.find((o) => o.value === dateRangeFilter)?.label
                      : `${formatFilterDate(resolvedDateBounds.from)} s/d ${formatFilterDate(resolvedDateBounds.to)}`}
                  </span>
                  <X size={12} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Table List */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Kendaraan</th>
                <th className="px-5 py-3">Aki Terpasang</th>
                <th className="px-5 py-3">Hari Sejak Beli</th>
                <th className="px-5 py-3">Status Follow-up</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {sortedReminders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-gray-400">
                    Tidak ada jadwal follow-up yang sesuai filter
                  </td>
                </tr>
              ) : (
                paginatedReminders.map((item) => (
                  <tr key={item.purchaseId} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex flex-col">
                        <span className="font-semibold text-gray-900 flex items-center gap-1.5">
                          {item.customerName}
                          {item.isAgen && (
                            <Badge variant="secondary" className="text-[10px] py-0 px-1">
                              Agen
                            </Badge>
                          )}
                        </span>
                        <span className="text-xs text-gray-500">{item.nomorTelp}</span>
                        {item.catatanCustomer && (
                          <span className="text-[11px] text-gray-400 italic line-clamp-1 mt-0.5 max-w-[200px]" title={item.catatanCustomer}>
                            Note: {item.catatanCustomer}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-col">
                        <span className="text-gray-800 font-medium">{item.jenisMobil}</span>
                        {item.platNomor ? (
                          <span className="text-xs font-mono text-gray-500 font-semibold bg-gray-100 rounded px-1.5 py-0.5 inline-block mt-0.5 self-start">
                            {item.platNomor}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400 italic">No Plat</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-col">
                        <span className="text-gray-800 font-medium">{item.merekAki} {item.tipeAki}</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-xs text-gray-500">{formatCurrency(item.hargaBeli)}</span>
                          <Badge variant="outline" className="text-[9px] py-0 px-1 h-3.5">
                            {item.tukarTambah ? 'TT' : 'Non-TT'}
                          </Badge>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-col">
                        <span className="font-semibold text-gray-800">{item.ageDays} hari</span>
                        <span className="text-xs text-gray-400">
                          {item.ageMonths} bln (Beli: {new Date(item.tanggalPembelian).toLocaleDateString('id-ID')})
                        </span>
                        <span className="text-[10px] text-gray-500 bg-gray-50 border border-gray-100 rounded px-1 py-0.5 self-start mt-0.5">
                          📍 {item.cabangNama}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant="outline" className={`${item.statusColor} border`}>
                        {item.statusText}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex flex-wrap gap-1.5 justify-end">
                        {item.followupState === 'pending' && (
                          <Button
                            size="sm"
                            className="flex items-center gap-1.5 ml-auto text-xs bg-blue-600 hover:bg-blue-700 text-white"
                            onClick={() => setActiveWaModal({
                              purchaseId: item.purchaseId,
                              customer: {
                                id: item.customerId,
                                nama: item.customerName,
                                nomor_telp: item.nomorTelp,
                                jenis_mobil: item.jenisMobil,
                                tanggal_pembelian: item.tanggalPembelian,
                              },
                              milestone: item.milestone,
                              tahap: 1,
                            })}
                          >
                            <MessageCircle size={14} />
                            Kirim WA 1
                          </Button>
                        )}

                        {item.followupState === 'followup_1' && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs text-green-700 border-green-300 hover:bg-green-50 h-8 font-medium"
                              onClick={() => handleMarkResponded(item)}
                            >
                              Ada Respon
                            </Button>
                            <Button
                              size="sm"
                              className="text-xs bg-amber-600 hover:bg-amber-700 text-white h-8 flex items-center gap-1"
                              onClick={() => setActiveWaModal({
                                purchaseId: item.purchaseId,
                                customer: {
                                  id: item.customerId,
                                  nama: item.customerName,
                                  nomor_telp: item.nomorTelp,
                                  jenis_mobil: item.jenisMobil,
                                  tanggal_pembelian: item.tanggalPembelian,
                                },
                                milestone: item.milestone,
                                tahap: 2,
                              })}
                            >
                              <MessageCircle size={14} />
                              Kirim WA 2
                            </Button>
                          </>
                        )}

                        {item.followupState === 'followup_2' && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs text-green-700 border-green-300 hover:bg-green-50 h-8 font-medium"
                              onClick={() => handleMarkResponded(item)}
                            >
                              Ada Respon
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs h-8 flex items-center gap-1 border-gray-300"
                              onClick={() => setActiveWaModal({
                                purchaseId: item.purchaseId,
                                customer: {
                                  id: item.customerId,
                                  nama: item.customerName,
                                  nomor_telp: item.nomorTelp,
                                  jenis_mobil: item.jenisMobil,
                                  tanggal_pembelian: item.tanggalPembelian,
                                },
                                milestone: item.milestone,
                                tahap: 2,
                              })}
                            >
                              <MessageCircle size={14} />
                              WA 2 Lagi
                            </Button>
                          </>
                        )}

                        {item.followupState === 'responded' && (
                          <span className="text-xs text-green-600 font-semibold flex items-center gap-1 bg-green-50 border border-green-200 px-2.5 py-1 rounded-lg">
                            ✓ Selesai
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={sortedReminders.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
          itemLabel="antrian follow-up"
        />
      </div>

      {activeWaModal && (
        <WAModal
          customer={activeWaModal.customer}
          vehiclePurchaseId={activeWaModal.purchaseId}
          milestone={activeWaModal.milestone}
          tahap={activeWaModal.tahap}
          onClose={() => {
            setActiveWaModal(null)
            fetchDashboardData()
          }}
          currentUserId={currentUserId}
        />
      )}
    </div>
  )
}
