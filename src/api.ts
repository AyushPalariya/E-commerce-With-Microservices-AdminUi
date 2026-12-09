import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

const API_BASE = import.meta.env.VITE_API_BASE_URL || ''

export function resolveProductImageUrl(image: string) {
  if (!image || /^(https?:)?\/\//i.test(image) || /^(data|blob):/i.test(image)) return image
  return `${API_BASE.replace(/\/$/, '')}/${image.replace(/^\//, '')}`
}

export interface LoginResponse {
  id: number
  name: string
  accessToken: string
  refreshToken: string
  email: string
  role: 'ROLE_USER' | 'ROLE_ADMIN'
}

export interface Product {
  id: number
  category: string
  description: string
  name: string
  colors: Array<{
    colorId?: number
    color: string
    colorOrderSequence?: number
    images: string
    sizes: Array<{ sizeId?: number; size: string; amount: number }>
  }>
  avgRating?: number
  gender: string
  discountPercentage?: number
  onSale?: boolean
}

export type ProductGender = 'MALE' | 'FEMALE' | 'BOYS' | 'GIRLS' | 'UNISEX'

export interface ProductCreate {
  category: string
  description: string
  name: string
  colors: Array<{
    color: string
    colorOrderSequence: number
    images?: string
    sizes: Array<{ size: string; amount: number }>
  }>
  avgRating: number
  gender: ProductGender
  discountPercentage: number
}

export interface ProductImageUpload {
  productIndex: number
  colorName: string
  file: File
}

export interface ProductColorImageUpdate {
  colorId: number
  images: string
}

export interface InventoryDto {
  id?: number
  name: string
  productId: number
  gender: string
  colors: Array<{
    colorId?: number
    color: string
    images?: string
    sizes: Array<{ sizeId?: number; size: string; totalQuantity: number }>
  }>
}

export interface InventoryCreateDto {
  name: string
  productId: number
  gender: string
  colors: Array<{
    colorId: number
    color: string
    images: string
    sizes: Array<{ sizeId: number; size: string; totalQuantity: number }>
  }>
}

export interface ReservationRecord {
  id?: number
  orderId?: number
  productId?: number
  productName?: string
  color?: string
  size?: string
  quantities?: number
  status?: string
  expiredAt?: string
}

export interface OrderPlace {
  orderId?: number
  userId?: number
  userEmail?: string
  name: string
  totalAmount?: number
  status?: string
  datetime?: string
  items: Array<{ product_id: number; quantities: number; product_name?: string }>
}

export interface UserProfile {
  id: number
  name: string
  email: string
  phone_no: string
  country?: string
  state?: string
  city?: string
  address?: string
  img?: string
}

export interface PageResponse<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
  first: boolean
  last: boolean
}

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

let refreshPromise: Promise<LoginResponse | null> | null = null

function storedSession(): LoginResponse | null {
  const stored = sessionStorage.getItem('admin-session')
  if (!stored) return null

  try {
    return JSON.parse(stored) as LoginResponse
  } catch {
    sessionStorage.removeItem('admin-session')
    window.dispatchEvent(new Event('admin-session-expired'))
    return null
  }
}

function expireAdminSession() {
  sessionStorage.removeItem('admin-session')
  window.dispatchEvent(new Event('admin-session-expired'))
}

function refreshAdminSession(): Promise<LoginResponse | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<LoginResponse>(`${API_BASE}/auth/refresh`, undefined, {
        withCredentials: true,
        timeout: 10_000,
      })
      .then(({ data }) => {
        if (data.role !== 'ROLE_ADMIN') {
          expireAdminSession()
          return null
        }
        sessionStorage.setItem('admin-session', JSON.stringify(data))
        return data
      })
      .catch((error: unknown) => {
        if (axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
          expireAdminSession()
        }
        return null
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

api.interceptors.request.use((config) => {
  if (!config.url?.startsWith('/auth/admin/login')) {
    const session = storedSession()
    if (session) config.headers.Authorization = `Bearer ${session.accessToken}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<{ message?: string; error?: string }>) => {
    const originalRequest = error.config as RetriableConfig | undefined
    const url = originalRequest?.url || ''
    const isAuthRoute =
      url.startsWith('/auth/admin/login') ||
      url.startsWith('/auth/refresh') ||
      url.startsWith('/auth/logout')

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthRoute) {
      originalRequest._retry = true
      const session = storedSession()
      if (session) {
        const refreshed = await refreshAdminSession()
        if (refreshed) {
          originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`
          return api(originalRequest)
        }
      }
    }

    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      (error.code === 'ECONNABORTED' ? 'The request timed out.' : 'Unable to connect to the API.')
    return Promise.reject(new Error(message))
  },
)

export async function adminLogin(email: string, password: string) {
  const { data } = await api.post<LoginResponse>('/auth/admin/login', { email, password })
  return data
}

export const productApi = {
  getAll: async (page = 0, size = 100) => {
    const { data } = await api.get<PageResponse<Product>>('/products/getAll', { params: { page, size } })
    return data
  },
  search: async (keyword: string, page = 0, size = 100) => {
    const { data } = await api.get<PageResponse<Product>>('/products/search', {
      params: { keyword, page, size },
    })
    return data
  },
  getById: async (id: number) => {
    const { data } = await api.get<Product>(`/products/get/${id}`)
    return data
  },
  add: async (products: ProductCreate[], images: ProductImageUpload[] = []) => {
    if (images.length === 0) {
      const { data } = await api.post<Product[]>('/products/add', products)
      return data
    }

    const formData = new FormData()
    formData.append('products', new Blob([JSON.stringify(products)], { type: 'application/json' }))
    images.forEach(({ productIndex, colorName, file }) => {
      formData.append('productIndexes', String(productIndex))
      formData.append('colorNames', colorName)
      formData.append('images', file)
    })
    const { data } = await api.post<Product[]>('/products/add', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },
  updateImage: async (id: number, colorId: number, colorName: string, newColorName: string, file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await api.patch<Record<string, string>>(`/products/update/image/${id}`, formData, {
      params: { colorId, colorName, newColorName },
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },
  update: async (
    id: number,
    fields: Partial<Pick<Product, 'name' | 'category' | 'description' | 'gender' | 'discountPercentage' | 'avgRating'>>,
  ) => {
    const { data } = await api.patch<Product>(`/products/update/${id}`, fields)
    return data
  },
  updateImages: async (id: number, colorImages: ProductColorImageUpdate[]) => {
    const { data } = await api.patch<Product>(`/products/update/${id}`, { colorImages })
    return data
  },
  delete: async (ids: number[]) => {
    const { data } = await api.delete<{ message: string }>('/products/delete', { data: ids })
    return data
  },
  deleteAll: async () => {
    await api.delete('/products/deleteAll')
  },
  clearCache: async () => {
    await api.get('/products/deleteCache')
  },
}

export async function getAllProducts(): Promise<Product[]> {
  const firstPage = await productApi.getAll(0, 20)
  const pages = [firstPage]

  for (let start = 1; start < firstPage.totalPages; start += 4) {
    const pageNumbers = Array.from(
      { length: Math.min(4, firstPage.totalPages - start) },
      (_, index) => start + index,
    )
    pages.push(...await Promise.all(pageNumbers.map((pageNumber) => productApi.getAll(pageNumber, 20))))
  }

  return pages.flatMap((page) => page.content)
}

export const inventoryApi = {
  getAll: async (page = 0, size = 20) => {
    const { data } = await api.get<PageResponse<InventoryDto>>('/inventory/stocks', { params: { page, size } })
    return data
  },
  getStockByName: async (name: string, page = 0, size = 20) => {
    const { data } = await api.post<PageResponse<InventoryDto>>('/inventory/stock-name', null, {
      params: { name, page, size },
    })
    return data
  },
  add: async (items: InventoryCreateDto[]) => {
    const { data } = await api.post<InventoryDto[]>('/inventory/add', items)
    return data
  },
  addStock: async (items: Array<{ productId: number; quantities: number; size: string; color: string }>) => {
    const { data } = await api.patch<InventoryDto[]>('/inventory/update', items)
    return data
  },
  delete: async (ids: number[]) => {
    await api.delete('/inventory/internal/delete', { data: ids })
  },
  deleteAll: async () => {
    await api.delete('/inventory/internal/deleteAll')
  },
  clearCache: async () => {
    await api.delete('/inventory/deleteCache')
  },
  getReservations: async (status: 'reserved' | 'released' | 'confirmed', page = 0, size = 20) => {
    const { data } = await api.get<PageResponse<ReservationRecord>>(`/inventory/${status}`, {
      params: { page, size },
    })
    return data
  },
}

export async function getAllInventory(): Promise<InventoryDto[]> {
  const firstPage = await inventoryApi.getAll(0, 20)
  const pages = [firstPage]

  for (let start = 1; start < firstPage.totalPages; start += 4) {
    const pageNumbers = Array.from(
      { length: Math.min(4, firstPage.totalPages - start) },
      (_, index) => start + index,
    )
    pages.push(...await Promise.all(pageNumbers.map((pageNumber) => inventoryApi.getAll(pageNumber, 20))))
  }

  return pages.flatMap((page) => page.content)
}

export async function getInventoryOverview(size = 20) {
  const firstPage = await inventoryApi.getAll(0, size)
  let totalUnitsInStock = firstPage.content.reduce(
    (total, item) => total + item.colors.reduce(
      (colorTotal, color) => colorTotal + color.sizes.reduce(
        (sizeTotal, stockSize) => sizeTotal + (stockSize.totalQuantity || 0),
        0,
      ),
      0,
    ),
    0,
  )

  for (let start = 1; start < firstPage.totalPages; start += 4) {
    const pageNumbers = Array.from(
      { length: Math.min(4, firstPage.totalPages - start) },
      (_, index) => start + index,
    )
    const pages = await Promise.all(pageNumbers.map((pageNumber) => inventoryApi.getAll(pageNumber, size)))
    totalUnitsInStock += pages.reduce(
      (total, page) => total + page.content.reduce(
        (pageTotal, item) => pageTotal + item.colors.reduce(
          (colorTotal, color) => colorTotal + color.sizes.reduce(
            (sizeTotal, stockSize) => sizeTotal + (stockSize.totalQuantity || 0),
            0,
          ),
          0,
        ),
        0,
      ),
      0,
    )
  }

  return { firstPage, totalUnitsInStock }
}

export const orderApi = {
  getAll: async (page = 0, size = 20) => {
    const { data } = await api.get<PageResponse<OrderPlace>>('/order/getAllOrders', { params: { page, size } })
    return data
  },
  search: async (keyword: string, page = 0, size = 20) => {
    const { data } = await api.get<PageResponse<OrderPlace>>('/order/search', { params: { keyword, page, size } })
    return data
  },
}

export const userApi = {
  getAll: async (page = 0, size = 20) => {
    const { data } = await api.get<PageResponse<UserProfile>>('/user/getAllProfile', { params: { page, size } })
    return data
  },
  search: async (keyword: string, page = 0, size = 20) => {
    const { data } = await api.get<PageResponse<UserProfile>>('/user/search', { params: { keyword, page, size } })
    return data
  },
}
