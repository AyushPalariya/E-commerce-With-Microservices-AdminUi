import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  BarChart3,
  Boxes,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Pencil,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Users,
  X,
  Image as ImageIcon,
} from 'lucide-react'
import {
  adminLogin,
  inventoryApi,
  isValidProductImageUrl,
  orderApi,
  productApi,
  resolveProductImageUrl,
  getInventoryOverview,
  userApi,
  type InventoryDto,
  type LoginResponse,
  type OrderPlace,
  type Product,
  type ProductFilters,
  type ProductSortBy,
  type ReservationRecord,
  type UserProfile,
} from './api'
import { AddInventory } from './pages/AddInventory'
import { AddProduct } from './pages/AddProduct'
import './App.css'

type Page = 'overview' | 'products' | 'inventory' | 'add-product' | 'add-inventory' | 'orders' | 'users'
type InventoryView = 'stock' | 'reserved' | 'released' | 'confirmed'
type ProductFilterDraft = {
  averageRating: string
  gender: string
  onSale: string
  color: string
  productSize: string
  minPrice: string
  maxPrice: string
  sortBy: ProductSortBy | ''
}
const PAGE_SIZE = 20
const EMPTY_PRODUCT_FILTER_DRAFT: ProductFilterDraft = {
  averageRating: '',
  gender: '',
  onSale: '',
  color: '',
  productSize: '',
  minPrice: '',
  maxPrice: '',
  sortBy: '',
}

const navItems: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'add-product', label: 'Add Product', icon: Package },
  { id: 'add-inventory', label: 'Add Inventory', icon: Boxes },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'users', label: 'Users', icon: Users },
]

function money(value?: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

function getSession(): LoginResponse | null {
  try {
    const value = sessionStorage.getItem('admin-session')
    return value ? JSON.parse(value) : null
  } catch {
    return null
  }
}

function App() {
  const [session, setSession] = useState<LoginResponse | null>(() => getSession())
  const [page, setPage] = useState<Page>('overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [products, setProducts] = useState<Product[]>([])
  const [productsPage, setProductsPage] = useState(0)
  const [productsTotalPages, setProductsTotalPages] = useState(0)
  const [productsTotal, setProductsTotal] = useState(0)
  const [recentlyCreatedProducts, setRecentlyCreatedProducts] = useState<Product[]>([])
  const [overviewTotals, setOverviewTotals] = useState({ products: 0, orders: 0, users: 0 })
  const [productSearchInput, setProductSearchInput] = useState('')
  const [productFilterDraft, setProductFilterDraft] = useState<ProductFilterDraft>({ ...EMPTY_PRODUCT_FILTER_DRAFT })
  const [productFilters, setProductFilters] = useState<ProductFilters>({})
  const [productSearchTrigger, setProductSearchTrigger] = useState(0)
  const [allUnitsInStock, setAllUnitsInStock] = useState(0)
  const [inventory, setInventory] = useState<InventoryDto[]>([])
  const [inventoryPage, setInventoryPage] = useState(0)
  const [inventoryTotalPages, setInventoryTotalPages] = useState(0)
  const [inventoryTotal, setInventoryTotal] = useState(0)
  const [stockAdditions, setStockAdditions] = useState<Record<string, string>>({})
  const [inventoryLookupName, setInventoryLookupName] = useState('')
  const [lookedUpStock, setLookedUpStock] = useState<InventoryDto[] | null>(null)
  const [stockLookupPage, setStockLookupPage] = useState(0)
  const [stockLookupTotalPages, setStockLookupTotalPages] = useState(0)
  const [stockLookupTotal, setStockLookupTotal] = useState(0)
  const [orders, setOrders] = useState<OrderPlace[]>([])
  const [ordersPage, setOrdersPage] = useState(0)
  const [ordersTotalPages, setOrdersTotalPages] = useState(0)
  const [ordersTotal, setOrdersTotal] = useState(0)
  const [orderSearchInput, setOrderSearchInput] = useState('')
  const [orderKeyword, setOrderKeyword] = useState('')
  const [orderSearchTrigger, setOrderSearchTrigger] = useState(0)
  const [users, setUsers] = useState<UserProfile[]>([])
  const [usersPage, setUsersPage] = useState(0)
  const [usersTotalPages, setUsersTotalPages] = useState(0)
  const [usersTotal, setUsersTotal] = useState(0)
  const [userSearchInput, setUserSearchInput] = useState('')
  const [userKeyword, setUserKeyword] = useState('')
  const [userSearchTrigger, setUserSearchTrigger] = useState(0)
  const [reservationRecords, setReservationRecords] = useState<ReservationRecord[]>([])
  const [inventoryView, setInventoryView] = useState<InventoryView>('stock')
  const [reservationPage, setReservationPage] = useState(0)
  const [reservationTotalPages, setReservationTotalPages] = useState(0)
  const [reservationTotal, setReservationTotal] = useState(0)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const [loginError, setLoginError] = useState('')

  const [showProductForm, setShowProductForm] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [showProductDetails, setShowProductDetails] = useState(false)
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null)
  const [productImageUrlDrafts, setProductImageUrlDrafts] = useState<Record<number, string>>({})
  const [productColorNameDrafts, setProductColorNameDrafts] = useState<Record<number, string>>({})
  const [productDetailsLoading, setProductDetailsLoading] = useState(false)
  const [savingProductImages, setSavingProductImages] = useState(false)
  const [productDetailsError, setProductDetailsError] = useState('')
  const [productName, setProductName] = useState('')
  const [productCategory, setProductCategory] = useState('Outerwear')
  const [productDescription, setProductDescription] = useState('')
  const [productGender, setProductGender] = useState('UNISEX')
  const [productDiscount, setProductDiscount] = useState('10')

  useEffect(() => {
    const handleExpiredSession = () => setSession(null)
    window.addEventListener('admin-session-expired', handleExpiredSession)
    return () => window.removeEventListener('admin-session-expired', handleExpiredSession)
  }, [])

  const refresh = useCallback(async () => {
    if (!session) return
    setLoading(true)
    setError('')
    try {
      const [productRes, stockOverview, orderRes, userRes] = await Promise.all([
        productApi.getAll(0, PAGE_SIZE),
        getInventoryOverview(PAGE_SIZE),
        orderApi.getAll(0, PAGE_SIZE),
        userApi.getAll(0, PAGE_SIZE),
      ])
      const stockRes = stockOverview.firstPage
      setProducts(productRes.content || [])
      setProductsPage(productRes.number)
      setProductsTotalPages(productRes.totalPages)
      setProductsTotal(productRes.totalElements)
      setOverviewTotals({
        products: productRes.totalElements,
        orders: orderRes.totalElements,
        users: userRes.totalElements,
      })
      setInventory(stockRes.content || [])
      setInventoryPage(stockRes.number)
      setInventoryTotalPages(stockRes.totalPages)
      setInventoryTotal(stockRes.totalElements)
      setAllUnitsInStock(stockOverview.totalUnitsInStock)
      setOrders(orderRes.content || [])
      setOrdersPage(orderRes.number)
      setOrdersTotalPages(orderRes.totalPages)
      setOrdersTotal(orderRes.totalElements)
      setUsers(userRes.content || [])
      setUsersPage(userRes.number)
      setUsersTotalPages(userRes.totalPages)
      setUsersTotal(userRes.totalElements)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard data')
    } finally {
      setLoading(false)
    }
  }, [session])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (page !== 'products') return

    let active = true
    const request = productApi.getAll(productsPage, PAGE_SIZE, productFilters)
    void request.then((result) => {
        if (!active) return
        setProducts(result.content || [])
        setProductsPage(result.number)
        setProductsTotalPages(result.totalPages)
        setProductsTotal(result.totalElements)
      }).catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Product fetch failed')
      })

    return () => {
      active = false
    }
  }, [page, productFilters, productsPage, productSearchTrigger])

  useEffect(() => {
    if (page !== 'users') return

    let active = true
    const request = userKeyword
      ? userApi.search(userKeyword, usersPage, PAGE_SIZE)
      : userApi.getAll(usersPage, PAGE_SIZE)
    void request.then((result) => {
        if (active) {
          setUsers(result.content || [])
          setUsersPage(result.number)
          setUsersTotalPages(result.totalPages)
          setUsersTotal(result.totalElements)
        }
      }).catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'User search failed')
      })

    return () => {
      active = false
    }
  }, [page, userKeyword, usersPage, userSearchTrigger])

  useEffect(() => {
    if (page !== 'orders') return

    let active = true
    const request = orderKeyword
      ? orderApi.search(orderKeyword, ordersPage, PAGE_SIZE)
      : orderApi.getAll(ordersPage, PAGE_SIZE)
    void request.then((result) => {
        if (active) {
          setOrders(result.content || [])
          setOrdersPage(result.number)
          setOrdersTotalPages(result.totalPages)
          setOrdersTotal(result.totalElements)
        }
      }).catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Order search failed')
      })

    return () => {
      active = false
    }
  }, [page, orderKeyword, ordersPage, orderSearchTrigger])

  useEffect(() => {
    if (!session || page !== 'inventory') return

    let active = true
    if (inventoryView === 'stock') {
      void inventoryApi.getAll(inventoryPage, PAGE_SIZE).then((result) => {
        if (!active) return
        setInventory(result.content || [])
        setInventoryPage(result.number)
        setInventoryTotalPages(result.totalPages)
        setInventoryTotal(result.totalElements)
      }).catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Inventory data fetch failed')
      })
    } else {
      void inventoryApi.getReservations(inventoryView, reservationPage, PAGE_SIZE).then((result) => {
        if (!active) return
        setReservationRecords(result.content || [])
        setReservationPage(result.number)
        setReservationTotalPages(result.totalPages)
        setReservationTotal(result.totalElements)
      }).catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Reservation history fetch failed')
      })
    }

    return () => {
      active = false
    }
  }, [session, page, inventoryView, inventoryPage, reservationPage])

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault()
    setLoginLoading(true)
    setLoginError('')
    try {
      const result = await adminLogin(email.trim(), password)
      if (result.role !== 'ROLE_ADMIN') {
        throw new Error('This account does not have administrator access.')
      }
      sessionStorage.setItem('admin-session', JSON.stringify(result))
      setSession(result)
      setPassword('')
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoginLoading(false)
    }
  }

  const logout = () => {
    sessionStorage.removeItem('admin-session')
    setSession(null)
  }

  const saveEditedProduct = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      if (!editingProduct) return
      await productApi.update(editingProduct.id, {
        name: productName.trim(),
        category: productCategory.trim(),
        description: productDescription.trim(),
        gender: productGender,
        discountPercentage: Number(productDiscount) || 0,
      })
      setShowProductForm(false)
      setEditingProduct(null)
      await refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update product')
    } finally {
      setLoading(false)
    }
  }

  const deleteProduct = async (id: number) => {
    if (!window.confirm(`Delete product #${id}?`)) return
    setLoading(true)
    try {
      await productApi.delete([id])
      setRecentlyCreatedProducts((current) => current.filter((product) => product.id !== id))
      await refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete product')
    } finally {
      setLoading(false)
    }
  }

  const deleteAllProducts = async () => {
    if (!window.confirm('Delete every product? This cannot be undone.')) return
    setLoading(true)
    setError('')
    try {
      await productApi.deleteAll()
      setRecentlyCreatedProducts([])
      await refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete products')
    } finally {
      setLoading(false)
    }
  }

  const clearCache = async () => {
    setLoading(true)
    try {
      await productApi.clearCache()
      await refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to clear cache')
    } finally {
      setLoading(false)
    }
  }

  const addStock = async (productId: number, color: string, size: string, addition: string) => {
    const quantities = Number(addition)
    if (!Number.isInteger(quantities) || quantities <= 0) {
      setError('Enter a positive whole number of units to add.')
      return
    }

    const key = `${productId}-${color}-${size}`
    setLoading(true)
    setError('')
    try {
      await inventoryApi.addStock([{ productId, quantities, size, color }])
      setStockAdditions((current) => {
        const next = { ...current }
        delete next[key]
        return next
      })
      await refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add inventory stock')
    } finally {
      setLoading(false)
    }
  }

  const deleteInventory = async (item: InventoryDto) => {
    if (!item.id) {
      setError(`Inventory record for product #${item.productId} has no inventory ID.`)
      return
    }
    if (!window.confirm(`Delete inventory for "${item.name}"?`)) return
    setLoading(true)
    try {
      await inventoryApi.delete([item.id])
      await refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete inventory')
    } finally {
      setLoading(false)
    }
  }

  const deleteAllInventory = async () => {
    if (!window.confirm('Delete all inventory records? Products will remain, but stock records will be removed.')) return
    setLoading(true)
    try {
      await inventoryApi.deleteAll()
      await refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete inventory')
    } finally {
      setLoading(false)
    }
  }

  const clearInventoryCache = async () => {
    setLoading(true)
    try {
      await inventoryApi.clearCache()
      await refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to clear inventory cache')
    } finally {
      setLoading(false)
    }
  }

  const loadReservationHistory = (view: Exclude<InventoryView, 'stock'>) => {
    setInventoryView(view)
    setReservationPage(0)
    setError('')
  }

  const loadStockNamePage = async (name: string, pageNumber: number) => {
    setLoading(true)
    setError('')
    try {
      const result = await inventoryApi.getStockByName(name, pageNumber, PAGE_SIZE)
      setLookedUpStock(result.content || [])
      setStockLookupPage(result.number)
      setStockLookupTotalPages(result.totalPages)
      setStockLookupTotal(result.totalElements)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Stock lookup failed')
    } finally {
      setLoading(false)
    }
  }

  const lookupStock = async (event: FormEvent) => {
    event.preventDefault()
    const name = inventoryLookupName.trim()
    if (!name) {
      setError('Enter a product name to look up inventory.')
      return
    }
    setStockLookupPage(0)
    await loadStockNamePage(name, 0)
  }

  const submitProductSearch = (event: FormEvent) => {
    event.preventDefault()
    const minPrice = productFilterDraft.minPrice.trim() ? Number(productFilterDraft.minPrice) : undefined
    const maxPrice = productFilterDraft.maxPrice.trim() ? Number(productFilterDraft.maxPrice) : undefined
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      setError('Minimum price cannot be greater than maximum price.')
      return
    }

    const filters: ProductFilters = {
      search: productSearchInput.trim() || undefined,
      averageRating: productFilterDraft.averageRating ? Number(productFilterDraft.averageRating) : undefined,
      gender: productFilterDraft.gender || undefined,
      onSale: productFilterDraft.onSale === '' ? undefined : productFilterDraft.onSale === 'true',
      color: productFilterDraft.color.trim() || undefined,
      product_size: productFilterDraft.productSize.trim() || undefined,
      minPrice,
      maxPrice,
      sortBy: productFilterDraft.sortBy || undefined,
    }
    setError('')
    setProductsPage(0)
    setProductFilters(filters)
    setProductSearchTrigger((value) => value + 1)
  }

  const clearProductSearch = () => {
    setProductSearchInput('')
    setProductFilterDraft({ ...EMPTY_PRODUCT_FILTER_DRAFT })
    setProductsPage(0)
    setProductFilters({})
    setProductSearchTrigger((value) => value + 1)
  }

  const submitOrderSearch = (event: FormEvent) => {
    event.preventDefault()
    setOrdersPage(0)
    setOrderKeyword(orderSearchInput.trim())
    setOrderSearchTrigger((value) => value + 1)
  }

  const clearOrderSearch = () => {
    setOrderSearchInput('')
    setOrdersPage(0)
    setOrderKeyword('')
    setOrderSearchTrigger((value) => value + 1)
  }

  const submitUserSearch = (event: FormEvent) => {
    event.preventDefault()
    setUsersPage(0)
    setUserKeyword(userSearchInput.trim())
    setUserSearchTrigger((value) => value + 1)
  }

  const clearUserSearch = () => {
    setUserSearchInput('')
    setUsersPage(0)
    setUserKeyword('')
    setUserSearchTrigger((value) => value + 1)
  }

  const startEditingProduct = async (id: number) => {
    setLoading(true)
    setError('')
    try {
      const product = await productApi.getById(id)
      setEditingProduct(product)
      setProductName(product.name)
      setProductCategory(product.category)
      setProductDescription(product.description)
      setProductGender(product.gender)
      setProductDiscount(String(product.discountPercentage || 0))
      setShowProductForm(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load product details')
    } finally {
      setLoading(false)
    }
  }

  const showProductDetailsById = async (id: number) => {
    setShowProductDetails(true)
    setViewingProduct(null)
    setProductImageUrlDrafts({})
    setProductColorNameDrafts({})
    setProductDetailsError('')
    setProductDetailsLoading(true)
    try {
      const product = await productApi.getById(id)
      setViewingProduct(product)
      setProductImageUrlDrafts(Object.fromEntries(
        product.colors.flatMap((color) => typeof color.colorId === 'number' ? [[color.colorId, color.images]] : []),
      ))
      setProductColorNameDrafts(Object.fromEntries(
        product.colors.flatMap((color) => typeof color.colorId === 'number' ? [[color.colorId, color.color]] : []),
      ))
    } catch (err: unknown) {
      setProductDetailsError(err instanceof Error ? err.message : 'Unable to load product details')
    } finally {
      setProductDetailsLoading(false)
    }
  }

  const closeProductDetails = () => {
    setShowProductDetails(false)
    setViewingProduct(null)
    setProductImageUrlDrafts({})
    setProductColorNameDrafts({})
    setProductDetailsError('')
  }

  const saveProductImages = async (event: FormEvent) => {
    event.preventDefault()
    if (!viewingProduct) return

    const imageUpdates = viewingProduct.colors.flatMap((color) => {
      if (typeof color.colorId !== 'number') return []
      const imageUrl = (productImageUrlDrafts[color.colorId] ?? color.images).trim()
      const newColorName = (productColorNameDrafts[color.colorId] ?? color.color).trim()
      if (imageUrl === color.images.trim() && newColorName === color.color.trim()) return []
      return [{
        colorId: color.colorId,
        colorName: color.color,
        newColorName,
        imageUrl,
      }]
    })
    if (imageUpdates.length === 0) return
    if (imageUpdates.some(({ newColorName }) => !newColorName)) {
      setProductDetailsError('Color name cannot be empty.')
      return
    }
    if (imageUpdates.some(({ imageUrl }) => !isValidProductImageUrl(imageUrl))) {
      setProductDetailsError('Enter a valid public HTTP or HTTPS image URL for each changed color.')
      return
    }

    setSavingProductImages(true)
    setProductDetailsError('')
    try {
      for (const { colorId, colorName, newColorName, imageUrl } of imageUpdates) {
        await productApi.updateImage(
          viewingProduct.id,
          colorId,
          colorName,
          imageUrl,
          newColorName === colorName ? undefined : newColorName,
        )
      }
      const updatedProduct = await productApi.getById(viewingProduct.id)
      setViewingProduct(updatedProduct)
      setProductImageUrlDrafts(Object.fromEntries(
        updatedProduct.colors.flatMap((color) => typeof color.colorId === 'number' ? [[color.colorId, color.images]] : []),
      ))
      setProductColorNameDrafts(Object.fromEntries(
        updatedProduct.colors.flatMap((color) => typeof color.colorId === 'number' ? [[color.colorId, color.color]] : []),
      ))
      await refresh()
    } catch (err: unknown) {
      setProductDetailsError(err instanceof Error ? err.message : 'Unable to update product images')
    } finally {
      setSavingProductImages(false)
    }
  }

  const closeProductForm = () => {
    setShowProductForm(false)
    setEditingProduct(null)
  }

  const filteredProducts = products
  const filteredUsers = users
  const filteredOrders = orders
  const hasProductImageChanges = Boolean(viewingProduct?.colors.some((color) => {
    if (typeof color.colorId !== 'number') return false
    const imageUrl = (productImageUrlDrafts[color.colorId] ?? color.images).trim()
    const colorName = (productColorNameDrafts[color.colorId] ?? color.color).trim()
    return imageUrl !== color.images.trim() || colorName !== color.color.trim()
  }))

  if (!session) {
    return (
      <main className="login-shell">
        <section className="login-brand">
          <div className="brand-mark"><BarChart3 size={26} /></div>
          <h1>Commerce<span>OS</span></h1>
          <p>Microservices administration console</p>
        </section>
        <section className="login-card">
          <div className="login-heading">
            <p>ADMIN PORTAL</p>
            <h2>Welcome back</h2>
            <span>Sign in with your administrator account</span>
          </div>
          {loginError && <div className="alert error">{loginError}</div>}
          <form onSubmit={handleLogin}>
            <label>Email address
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@store.com" required />
            </label>
            <label>Password
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter password" required />
            </label>
            <button className="primary login-button" type="submit" disabled={loginLoading}>
              {loginLoading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </section>
      </main>
    )
  }

  return (
    <div className="app-shell">
      {sidebarOpen && <button className="backdrop" aria-label="Close menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark small"><BarChart3 size={21} /></div>
          <div><strong>CommerceOS</strong><span>Administrator</span></div>
          <button className="icon-button close-sidebar" onClick={() => setSidebarOpen(false)}><X size={18} /></button>
        </div>
        <nav>
          <p className="nav-label">WORKSPACE</p>
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                className={page === item.id ? 'active' : ''}
                onClick={() => { setPage(item.id); setSidebarOpen(false) }}
              >
                <Icon size={18} /><span>{item.label}</span>
              </button>
            )
          })}
        </nav>
        <div className="sidebar-user">
          <div className="avatar">{session.name?.slice(0, 1).toUpperCase()}</div>
          <div><strong>{session.name}</strong><span>{session.email}</span></div>
          <button className="icon-button" title="Sign out" onClick={logout}><LogOut size={17} /></button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setSidebarOpen(true)}><Menu size={20} /></button>
          <div className="topbar-title">
            <span>ADMIN WORKSPACE</span>
            <strong>{navItems.find((item) => item.id === page)?.label}</strong>
          </div>
          <div className="top-actions">
            <button className="icon-button" title="Refresh" onClick={() => void refresh()}><RefreshCw size={18} className={loading ? 'spinning' : ''} /></button>
            <div className="top-avatar">{session.name?.slice(0, 1).toUpperCase()}</div>
          </div>
        </header>

        <div className="content">
          {error && <div className="alert error">{error}<button onClick={() => setError('')}><X size={14} /></button></div>}

          {page === 'overview' && (
            <>
              <div className="page-heading">
                <div><p>CONTROL CENTER</p><h1>Overview</h1></div>
                <button className="secondary" onClick={() => void clearCache()}>Clear product cache</button>
              </div>
              <section className="stats-grid">
                <article className="stat-card"><div className="stat-icon blue"><Package size={20} /></div><div><span>All products</span><strong>{overviewTotals.products}</strong></div></article>
                <article className="stat-card"><div className="stat-icon purple"><Boxes size={20} /></div><div><span>All units in stock</span><strong>{allUnitsInStock}</strong></div></article>
                <article className="stat-card"><div className="stat-icon orange"><ShoppingBag size={20} /></div><div><span>Total orders</span><strong>{overviewTotals.orders}</strong></div></article>
                <article className="stat-card"><div className="stat-icon green"><Users size={20} /></div><div><span>Customers</span><strong>{overviewTotals.users}</strong></div></article>
              </section>
              <section className="panel">
                <div className="panel-heading"><div><h2>Recent orders</h2><p>Latest activity across your storefront</p></div><button className="text-button" onClick={() => setPage('orders')}>View all</button></div>
                <OrderTable orders={orders.slice(0, 6)} />
              </section>
            </>
          )}

          {page === 'products' && (
            <>
              <div className="page-heading">
                <div><p>CATALOG</p><h1>Products</h1></div>
                <div className="heading-actions">
                  <button className="secondary" onClick={() => void deleteAllProducts()}>Delete all</button>
                  <button className="primary" onClick={() => { setError(''); setPage('add-product') }}>Add Products</button>
                </div>
              </div>
              <section className="panel">
                <div className="panel-heading data-toolbar">
                  <div><h2>Product catalog</h2><p>{productsTotal} products</p></div>
                  <form className="product-filters" onSubmit={submitProductSearch}>
                    <label>Search products
                      <input value={productSearchInput} onChange={(event) => setProductSearchInput(event.target.value)} placeholder="Product name or keyword" />
                    </label>
                    <label>Average rating
                      <input type="number" min="0" max="5" step="0.1" value={productFilterDraft.averageRating} onChange={(event) => setProductFilterDraft((current) => ({ ...current, averageRating: event.target.value }))} placeholder="Any rating" />
                    </label>
                    <label>Gender
                      <select value={productFilterDraft.gender} onChange={(event) => setProductFilterDraft((current) => ({ ...current, gender: event.target.value }))}>
                        <option value="">All genders</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="BOYS">Boys</option><option value="GIRLS">Girls</option><option value="UNISEX">Unisex</option>
                      </select>
                    </label>
                    <label>Sale status
                      <select value={productFilterDraft.onSale} onChange={(event) => setProductFilterDraft((current) => ({ ...current, onSale: event.target.value }))}>
                        <option value="">Any status</option><option value="true">On sale</option><option value="false">Not on sale</option>
                      </select>
                    </label>
                    <label>Color
                      <input value={productFilterDraft.color} onChange={(event) => setProductFilterDraft((current) => ({ ...current, color: event.target.value }))} placeholder="Any color" />
                    </label>
                    <label>Product size
                      <input value={productFilterDraft.productSize} onChange={(event) => setProductFilterDraft((current) => ({ ...current, productSize: event.target.value }))} placeholder="Any size" />
                    </label>
                    <label>Minimum price
                      <input type="number" min="0" step="0.01" value={productFilterDraft.minPrice} onChange={(event) => setProductFilterDraft((current) => ({ ...current, minPrice: event.target.value }))} placeholder="No minimum" />
                    </label>
                    <label>Maximum price
                      <input type="number" min="0" step="0.01" value={productFilterDraft.maxPrice} onChange={(event) => setProductFilterDraft((current) => ({ ...current, maxPrice: event.target.value }))} placeholder="No maximum" />
                    </label>
                    <label>Sort by
                      <select value={productFilterDraft.sortBy} onChange={(event) => setProductFilterDraft((current) => ({ ...current, sortBy: event.target.value as ProductSortBy | '' }))}>
                        <option value="">Default (ID descending)</option>
                        <option value="price_asc">Price: low to high</option>
                        <option value="price_desc">Price: high to low</option>
                        <option value="rating_asc">Rating: low to high</option>
                        <option value="rating_desc">Rating: high to low</option>
                        <option value="name_asc">Name: A to Z</option>
                        <option value="name_desc">Name: Z to A</option>
                        <option value="newest">Newest</option>
                        <option value="oldest">Oldest</option>
                      </select>
                    </label>
                    <div className="product-filter-actions">
                      <button className="primary compact" type="submit"><Search size={14} />Apply filters</button>
                      <button className="secondary compact" type="button" onClick={clearProductSearch}>Clear</button>
                    </div>
                  </form>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Product</th><th>Category</th><th>Gender</th><th>Price</th><th>Discount</th><th></th></tr></thead>
                    <tbody>
                      {filteredProducts.map((product) => (
                        <tr key={product.id}>
                          <td>
                            <button type="button" className="product-name-link" onClick={() => void showProductDetailsById(product.id)} title={`View details for ${product.name}`}>
                              {product.name}
                            </button>
                            <span className="muted">#{product.id}</span>
                          </td>
                          <td>{product.category}</td><td><span className="status neutral">{product.gender}</span></td>
                          <td>{money(product.colors?.[0]?.sizes?.[0]?.amount)}</td>
                          <td>{product.discountPercentage || 0}%</td>
                          <td><div className="row-actions">
                            <button className="icon-button" title="Edit product" onClick={() => void startEditingProduct(product.id)}><Pencil size={15} /></button>
                            <button className="icon-button danger" title="Delete" onClick={() => void deleteProduct(product.id)}><Trash2 size={16} /></button>
                          </div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {products.length === 0 && <div className="empty">No products found</div>}
                </div>
                <Pagination currentPage={productsPage} totalPages={productsTotalPages} totalItems={productsTotal} onPageChange={setProductsPage} />
              </section>
            </>
          )}

          {page === 'inventory' && (
            <>
              <div className="page-heading">
                <div><p>WAREHOUSE</p><h1>Inventory</h1></div>
                <div className="heading-actions">
                  <button className="primary" onClick={() => { setError(''); setPage('add-inventory') }}>Add Inventory</button>
                  <button className="secondary" onClick={() => void clearInventoryCache()}>Clear cache</button>
                  <button className="secondary danger-button" onClick={() => void deleteAllInventory()}>Delete all stock</button>
                </div>
              </div>
              <section className="panel">
                <div className="panel-heading inventory-tabs">
                  <div><h2>{inventoryView === 'stock' ? 'Stock levels' : `${inventoryView[0].toUpperCase()}${inventoryView.slice(1)} reservations`}</h2><p>{inventoryView === 'stock' ? `${inventoryTotal} tracked products` : `${reservationTotal} records`}</p></div>
                  <div className="heading-actions">
                    {(['stock', 'reserved', 'released', 'confirmed'] as const).map((view) => (
                      <button
                        key={view}
                        className={inventoryView === view ? 'tab-button selected' : 'tab-button'}
                        onClick={() => {
                          if (view === 'stock') {
                            setInventoryView('stock')
                            setInventoryPage(0)
                          }
                          else void loadReservationHistory(view)
                        }}
                      >
                        {view[0].toUpperCase() + view.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <form className="inventory-lookup" onSubmit={(event) => void lookupStock(event)}>
                  <label>Get stock by product name
                    <input value={inventoryLookupName} onChange={(event) => setInventoryLookupName(event.target.value)} placeholder="Enter product name" required />
                  </label>
                  <button className="primary" type="submit" disabled={loading}><Search size={14} />Search</button>
                </form>
                {lookedUpStock && (
                  <div className="lookup-results">
                    <div className="lookup-result-heading">
                      <strong>{lookedUpStock.length} inventory records found</strong>
                      <button className="text-button" type="button" onClick={() => setLookedUpStock(null)}>Clear results</button>
                    </div>
                    {lookedUpStock.length === 0 && <div className="empty">No inventory records matched that product name.</div>}
                    {lookedUpStock.map((stock) => (
                      <div className="lookup-result" key={stock.id ?? stock.productId}>
                        <div className="lookup-result-heading">
                          <div><strong>{stock.name}</strong><span>Product #{stock.productId}</span></div>
                        </div>
                        <div className="lookup-variants">
                          {stock.colors.flatMap((color) => color.sizes.map((size) => (
                            <span key={`${stock.productId}-${color.color}-${size.size}`}>{color.color} / {size.size}: <strong>{size.totalQuantity}</strong></span>
                          )))}
                        </div>
                      </div>
                    ))}
                    <Pagination
                      currentPage={stockLookupPage}
                      totalPages={stockLookupTotalPages}
                      totalItems={stockLookupTotal}
                      onPageChange={(nextPage) => void loadStockNamePage(inventoryLookupName.trim(), nextPage)}
                    />
                  </div>
                )}
                {inventoryView !== 'stock' ? (
                  <div className="table-wrap">
                    <table>
                     <thead><tr>
                       <th>Reservation</th><th>Order</th><th>Product</th><th>Variant</th><th>Quantity</th>
                       {inventoryView !== 'confirmed' && <th>Expired at</th>}
                     </tr></thead>
                      <tbody>{reservationRecords.map((record) => (
                        <tr key={record.id ?? `${record.orderId}-${record.productId}-${record.color}-${record.size}`}>
                          <td>#{record.id ?? '—'}</td>
                          <td>#{record.orderId ?? '—'}</td>
                          <td>
                            <strong>{record.productName || 'Product name unavailable'}</strong>
                            <span className="muted">#{record.productId ?? '—'}</span>
                          </td>
                          <td>{[record.color, record.size].filter(Boolean).join(' / ') || '—'}</td>
                         <td>{record.quantities ?? '—'}</td>
                         {inventoryView !== 'confirmed' && (
                           <td>{record.expiredAt ? new Date(record.expiredAt).toLocaleString() : '—'}</td>
                         )}
                        </tr>
                      ))}</tbody>
                    </table>
                    {reservationRecords.length === 0 && <div className="empty">No reservation records found</div>}
                  </div>
                ) : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Product</th><th>Variant</th><th>Size</th><th>Current stock</th><th>Add stock</th><th>Actions</th></tr></thead>
                    <tbody>
                      {inventory.flatMap((item) => item.colors.flatMap((color) => color.sizes.map((size) => (
                        <tr key={`${item.productId}-${color.color}-${size.size}`}>
                          <td><strong>{item.name}</strong><span className="muted">#{item.productId}</span></td>
                          <td>{color.color}</td><td>{size.size}</td>
                          <td>{size.totalQuantity}</td>
                          <td>
                            <input
                              className="stock-input"
                              type="number"
                              min="1"
                              step="1"
                              value={stockAdditions[`${item.productId}-${color.color}-${size.size}`] || ''}
                              placeholder="Units"
                              onChange={(event) => setStockAdditions((current) => ({
                                ...current,
                                [`${item.productId}-${color.color}-${size.size}`]: event.target.value,
                              }))}
                            />
                          </td>
                          <td><div className="row-actions">
                            <button
                              className="secondary compact"
                              onClick={() => void addStock(
                                item.productId,
                                color.color,
                                size.size,
                                stockAdditions[`${item.productId}-${color.color}-${size.size}`] || '',
                              )}
                            >
                              Add
                            </button>
                            <button className="icon-button danger" title="Delete inventory record" onClick={() => void deleteInventory(item)}><Trash2 size={15} /></button>
                          </div></td>
                        </tr>
                      ))))}
                    </tbody>
                  </table>
                  {inventory.length === 0 && <div className="empty">No inventory records found</div>}
                </div>
                )}
                {inventoryView === 'stock' ? (
                  <Pagination
                    currentPage={inventoryPage}
                    totalPages={inventoryTotalPages}
                    totalItems={inventoryTotal}
                    onPageChange={setInventoryPage}
                  />
                ) : (
                  <Pagination
                    currentPage={reservationPage}
                    totalPages={reservationTotalPages}
                    totalItems={reservationTotal}
                    onPageChange={setReservationPage}
                  />
                )}
              </section>
            </>
          )}

          <div hidden={page !== 'add-product'}>
            <AddProduct onProductsCreated={(newProducts) => {
              setRecentlyCreatedProducts((current) => {
                const byId = new Map(current.map((product) => [product.id, product]))
                newProducts.forEach((product) => byId.set(product.id, product))
                return Array.from(byId.values())
              })
              void refresh()
            }} />
          </div>

          <div hidden={page !== 'add-inventory'}>
            <AddInventory
              active={page === 'add-inventory'}
              recentlyCreatedProducts={recentlyCreatedProducts}
              onSaved={() => { void refresh() }}
            />
          </div>

          {page === 'orders' && (
            <>
              <div className="page-heading"><div><p>SALES</p><h1>Orders</h1></div></div>
              <section className="panel">
                <div className="panel-heading data-toolbar">
                  <div><h2>All orders</h2><p>{ordersTotal} orders</p></div>
                  <form className="table-search" onSubmit={submitOrderSearch}>
                    <input value={orderSearchInput} onChange={(event) => setOrderSearchInput(event.target.value)} placeholder="Customer name or email" />
                    <button className="primary compact" type="submit"><Search size={14} />Search orders</button>
                    {orderKeyword && <button className="secondary compact" type="button" onClick={clearOrderSearch}>Clear</button>}
                  </form>
                </div>
                <OrderTable orders={filteredOrders} full />
                <Pagination currentPage={ordersPage} totalPages={ordersTotalPages} totalItems={ordersTotal} onPageChange={setOrdersPage} />
              </section>
            </>
          )}

          {page === 'users' && (
            <>
              <div className="page-heading"><div><p>CUSTOMERS</p><h1>User profiles</h1></div></div>
              <section className="panel">
                <div className="panel-heading data-toolbar">
                  <div><h2>Registered users</h2><p>{usersTotal} profiles</p></div>
                  <form className="table-search" onSubmit={submitUserSearch}>
                    <input value={userSearchInput} onChange={(event) => setUserSearchInput(event.target.value)} placeholder="User name or email" />
                    <button className="primary compact" type="submit"><Search size={14} />Search users</button>
                    {userKeyword && <button className="secondary compact" type="button" onClick={clearUserSearch}>Clear</button>}
                  </form>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>User</th><th>Email</th><th>Phone</th><th>Location</th></tr></thead>
                    <tbody>{filteredUsers.map((user) => (
                      <tr key={user.id}>
                        <td><div className="user-cell"><div className="avatar small-avatar">{user.name?.slice(0, 1).toUpperCase()}</div><strong>{user.name}</strong></div></td>
                        <td>{user.email}</td><td>{user.phone_no || '—'}</td><td>{[user.city, user.state, user.country].filter(Boolean).join(', ') || '—'}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                  {filteredUsers.length === 0 && <div className="empty">No user profiles found</div>}
                </div>
                <Pagination currentPage={usersPage} totalPages={usersTotalPages} totalItems={usersTotal} onPageChange={setUsersPage} />
              </section>
            </>
          )}
        </div>
      </main>

      {showProductForm && editingProduct && (
        <div className="modal-backdrop" onMouseDown={closeProductForm}>
          <section className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-heading">
              <div><p>EDIT CATALOG ITEM</p><h2>Edit product</h2></div>
              <button type="button" className="icon-button" onClick={closeProductForm} aria-label="Close"><X size={18} /></button>
            </div>
            <form onSubmit={saveEditedProduct} className="product-form">
              <label>Product name<input required value={productName} onChange={(event) => setProductName(event.target.value)} /></label>
              <div className="form-grid">
                <label>Category<input value={productCategory} onChange={(event) => setProductCategory(event.target.value)} /></label>
                <label>Gender<select value={productGender} onChange={(event) => setProductGender(event.target.value)}><option>UNISEX</option><option>MALE</option><option>FEMALE</option><option>BOYS</option><option>GIRLS</option></select></label>
              </div>
              <label>Description<textarea value={productDescription} onChange={(event) => setProductDescription(event.target.value)} /></label>
              <label>Discount (%)<input type="number" min="0" max="100" value={productDiscount} onChange={(event) => setProductDiscount(event.target.value)} /></label>
              {error && <div className="alert error">{error}<button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={14} /></button></div>}
              <div className="modal-actions"><button type="button" className="secondary" onClick={closeProductForm}>Cancel</button><button className="primary" type="submit" disabled={loading}>{loading ? 'Saving...' : 'Save changes'}</button></div>
            </form>
          </section>
        </div>
      )}
      {showProductDetails && (
        <div className="modal-backdrop" onMouseDown={closeProductDetails}>
          <section className="modal product-details-modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-heading">
              <div><p>PRODUCT DETAILS</p><h2>{viewingProduct?.name || 'Loading product...'}</h2></div>
              <button type="button" className="icon-button" onClick={closeProductDetails} aria-label="Close"><X size={18} /></button>
            </div>
            {productDetailsLoading && <div className="product-details-loading"><RefreshCw size={17} className="spinning" /> Loading product details...</div>}
            {productDetailsError && <div className="alert error product-details-alert" role="alert">{productDetailsError}</div>}
            {viewingProduct && (
              <form className="product-image-form" onSubmit={saveProductImages}>
                <div className="product-detail-summary">
                  <span>Product ID: <strong>{viewingProduct.id}</strong></span>
                  <span>Category: <strong>{viewingProduct.category}</strong></span>
                  <span>Gender: <strong>{viewingProduct.gender}</strong></span>
                </div>
                <p className="product-image-help">Enter a public HTTP or HTTPS image URL. ProductService stores the URL and does not upload image files. You can rename the color at the same time; its variant IDs are preserved. Inventory labels are not changed.</p>
                {viewingProduct.colors.map((color, colorIndex) => (
                  <section className="product-image-card" key={color.colorId ?? `${color.color}-${colorIndex}`}>
                    <div className="product-image-preview">
                      {(productImageUrlDrafts[color.colorId ?? -1] ?? color.images)
                        ? <img src={resolveProductImageUrl(productImageUrlDrafts[color.colorId ?? -1] ?? color.images)} alt={`${viewingProduct.name} - ${color.color}`} />
                        : <ImageIcon size={28} />}
                    </div>
                    <div className="product-image-fields">
                      <div className="product-image-title"><span>Color ID: {color.colorId ?? 'Unavailable'}</span></div>
                      <label>Color name
                        <input
                          type="text"
                          value={productColorNameDrafts[color.colorId ?? -1] ?? color.color}
                          disabled={typeof color.colorId !== 'number' || savingProductImages}
                          onChange={(event) => {
                            if (typeof color.colorId === 'number') {
                              setProductColorNameDrafts((current) => ({ ...current, [color.colorId as number]: event.target.value }))
                            }
                          }}
                        />
                      </label>
                      <label>Image URL
                        <input
                          type="url"
                          value={productImageUrlDrafts[color.colorId ?? -1] ?? color.images}
                          disabled={typeof color.colorId !== 'number' || savingProductImages}
                          placeholder="https://example.com/product-image.jpg"
                          required
                          onChange={(event) => {
                            if (typeof color.colorId !== 'number') return
                            setProductDetailsError('')
                            setProductImageUrlDrafts((current) => ({
                              ...current,
                              [color.colorId as number]: event.target.value,
                            }))
                          }}
                        />
                        <small>Enter a publicly accessible image URL.</small>
                      </label>
                    </div>
                  </section>
                ))}
                <div className="modal-actions">
                  <button type="button" className="secondary" onClick={closeProductDetails}>Close</button>
                  <button className="primary" type="submit" disabled={savingProductImages || !hasProductImageChanges}>
                    {savingProductImages ? 'Saving changes...' : 'Save image changes'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function OrderTable({ orders, full = false }: { orders: OrderPlace[]; full?: boolean }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th>{full && <th>Date</th>}</tr></thead>
        <tbody>{orders.map((order) => (
          <tr key={order.orderId}>
            <td><strong>#{order.orderId}</strong></td>
            <td><strong>{order.name}</strong><span className="muted">{order.userEmail}</span></td>
            <td>{order.items?.length || 0}</td>
            <td>{money(order.totalAmount)}</td>
            <td><span className={`status ${order.status === 'CONFIRMED' ? 'success' : 'warning'}`}>{order.status || 'PENDING'}</span></td>
            {full && <td>{order.datetime ? new Date(order.datetime).toLocaleDateString() : '—'}</td>}
          </tr>
        ))}</tbody>
      </table>
      {orders.length === 0 && <div className="empty">No orders found</div>}
    </div>
  )
}

function Pagination({
  currentPage,
  totalPages,
  totalItems,
  onPageChange,
}: {
  currentPage: number
  totalPages: number
  totalItems: number
  onPageChange: (page: number) => void
}) {
  if (totalPages <= 1) return null

  return (
    <div className="pagination">
      <span>Page {currentPage + 1} of {totalPages} · {totalItems} total</span>
      <div>
        <button className="secondary compact" disabled={currentPage === 0} onClick={() => onPageChange(currentPage - 1)}>
          Previous
        </button>
        <button className="secondary compact" disabled={currentPage >= totalPages - 1} onClick={() => onPageChange(currentPage + 1)}>
          Next
        </button>
      </div>
    </div>
  )
}

export default App
