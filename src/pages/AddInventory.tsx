import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { CheckCircle2, ChevronDown, LoaderCircle, Plus, RefreshCw, Save, Search, Trash2 } from 'lucide-react'
import { getAllInventory, getAllProducts, inventoryApi, productApi, type InventoryCreateDto, type Product } from '../api'
import { JsonPreview } from '../components/JsonPreview'
import { newFormKey } from '../utils/formKey'
import { hasGeneratedInventoryIds } from '../utils/productDto'

type InventoryDraft = {
  key: string
  productId: string
  product: Product | null
  quantities: Record<string, string>
  loadingProduct: boolean
}

function makeInventoryDraft(): InventoryDraft {
  return { key: newFormKey(), productId: '', product: null, quantities: {}, loadingProduct: false }
}

function quantityKey(colorId: number | undefined, sizeId: number | undefined) {
  return `${colorId}-${sizeId}`
}

function previewQuantity(value: string | undefined) {
  return value?.trim() ? Number(value) : null
}

function inventoryPreview(records: InventoryDraft[]) {
  return records.flatMap((record) => {
    const product = record.product
    if (!product) return []
    return [{
      name: product.name,
      productId: product.id,
      gender: product.gender,
      colors: product.colors.map((color) => ({
        colorId: color.colorId,
        color: color.color,
        images: color.images,
        sizes: color.sizes.map((size) => ({
          sizeId: size.sizeId,
          size: size.size,
          totalQuantity: previewQuantity(record.quantities[quantityKey(color.colorId, size.sizeId)]),
        })),
      })),
    }]
  })
}

function buildInventoryPayload(records: InventoryDraft[]): InventoryCreateDto[] {
  if (records.length === 0) throw new Error('Add at least one inventory record.')
  const selectedIds = new Set<number>()

  return records.map((record, recordIndex) => {
    const product = record.product
    if (!product || !record.productId) throw new Error(`Select a product for inventory record ${recordIndex + 1}.`)
    if (Number(record.productId) !== product.id) {
      throw new Error(`Product details changed for inventory record ${recordIndex + 1}. Re-select the product.`)
    }
    if (selectedIds.has(product.id)) {
      throw new Error(`${product.name} is selected more than once. Each product can only be added once per request.`)
    }
    selectedIds.add(product.id)
    if (!hasGeneratedInventoryIds(product)) {
      throw new Error(`${product.name} is missing ProductService-generated variant IDs. Refresh the product details before continuing.`)
    }

    return {
      name: product.name,
      productId: product.id,
      gender: product.gender,
      colors: product.colors.map((color) => {
        const colorId = color.colorId
        if (typeof colorId !== 'number' || !Number.isSafeInteger(colorId) || colorId <= 0) {
          throw new Error(`${product.name} is missing a generated color ID.`)
        }
        return {
          colorId,
          color: color.color,
          images: color.images,
          sizes: color.sizes.map((size) => {
            const sizeId = size.sizeId
            if (typeof sizeId !== 'number' || !Number.isSafeInteger(sizeId) || sizeId <= 0) {
              throw new Error(`${product.name} / ${color.color} is missing a generated size ID.`)
            }
            const value = record.quantities[quantityKey(colorId, sizeId)]
            const totalQuantity = Number(value)
            if (!value?.trim() || !Number.isSafeInteger(totalQuantity) || totalQuantity <= 0) {
              throw new Error(`Enter a positive whole-number quantity for ${product.name} / ${color.color} / ${size.size}.`)
            }
            return {
              sizeId,
              size: size.size,
              totalQuantity,
            }
          }),
        }
      }),
    }
  })
}

function ProductPicker({
  active,
  productId,
  product,
  loadingProduct,
  disabled,
  availableProducts,
  existingInventoryIds,
  selectedIds,
  recentlyCreatedProducts,
  onSelect,
  onChange,
}: {
  active: boolean
  productId: string
  product: Product | null
  loadingProduct: boolean
  disabled: boolean
  availableProducts: Product[]
  existingInventoryIds: Set<number>
  selectedIds: Set<number>
  recentlyCreatedProducts: Product[]
  onSelect: (productId: number) => void
  onChange: () => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Product[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [open, setOpen] = useState(false)
  const [pendingProduct, setPendingProduct] = useState<Product | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const resultsId = useId()

  useEffect(() => {
    const keyword = query.trim()
    if (!active || !open || !keyword) return

    let current = true
    const timer = window.setTimeout(() => {
      setSearching(true)
      setSearchError('')
      void productApi.getAll(0, 20, { search: keyword }).then((page) => {
        if (!current) return
        const matches = new Map(page.content.map((item) => [item.id, item]))
        recentlyCreatedProducts
          .filter((item) => item.name.toLocaleLowerCase().includes(keyword.toLocaleLowerCase()))
          .forEach((item) => matches.set(item.id, item))
        setResults(Array.from(matches.values()).sort((first, second) => first.name.localeCompare(second.name)))
      }).catch((requestError: unknown) => {
        if (current) setSearchError(requestError instanceof Error ? requestError.message : 'Unable to search products.')
      }).finally(() => {
        if (current) setSearching(false)
      })
    }, 250)

    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [active, open, query, recentlyCreatedProducts])

  const isSelected = Boolean(productId)
  const selectedProductName = product?.name || pendingProduct?.name || `Loading product #${productId}...`
  const allProductsById = new Map(availableProducts.map((item) => [item.id, item]))
  recentlyCreatedProducts.forEach((item) => allProductsById.set(item.id, item))
  const displayedProducts = query.trim()
    ? results
    : Array.from(allProductsById.values()).sort((first, second) => first.name.localeCompare(second.name))

  const chooseProduct = (item: Product) => {
    setPendingProduct(item)
    setQuery('')
    setResults([])
    setOpen(false)
    onSelect(item.id)
  }

  const changeProduct = () => {
    setPendingProduct(null)
    setOpen(true)
    setQuery('')
    setResults([])
    onChange()
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }

  return (
    <div
      className="inventory-product-picker"
      onBlur={(event) => {
        const nextTarget = event.relatedTarget
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) setOpen(false)
      }}
    >
      <span className="product-picker-label">Existing product</span>
      {isSelected ? (
        <div className="product-picker-selected">
          <div className="product-picker-selected-name">
            {loadingProduct && <LoaderCircle size={15} className="spinning" />}
            <span>{selectedProductName}</span>
            {product && <small>Product ID: {product.id}</small>}
          </div>
          <button type="button" className="secondary compact" disabled={loadingProduct || disabled} onClick={changeProduct}>Change</button>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="product-picker-trigger"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={resultsId}
            disabled={disabled}
            onClick={() => {
              const nextOpen = !open
              setOpen(nextOpen)
              if (nextOpen) window.setTimeout(() => inputRef.current?.focus(), 0)
            }}
          >
            <span><Search size={16} aria-hidden="true" />Choose a product</span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          {open && !disabled && (
            <div className="product-picker-dropdown">
              <div className="product-picker-input-wrap">
                <Search size={16} aria-hidden="true" />
                <input
                  ref={inputRef}
                  type="search"
                  role="combobox"
                  aria-label="Search products by name"
                  aria-autocomplete="list"
                  aria-expanded={open}
                  aria-controls={resultsId}
                  placeholder="Search by product name..."
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setResults([])
                    setSearchError('')
                    setOpen(true)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') setOpen(false)
                  }}
                />
              </div>
              {!query.trim() && displayedProducts.length > 0 && <div className="product-picker-message">All products · {displayedProducts.length}</div>}
              {!query.trim() && displayedProducts.length === 0 && <div className="product-picker-message">No products are available yet. Add products first.</div>}
              {query.trim() && searching && <div className="product-picker-message"><LoaderCircle size={15} className="spinning" /> Searching products...</div>}
              {searchError && <div className="product-picker-message error" role="alert">{searchError}</div>}
              {query.trim() && !searching && !searchError && results.length === 0 && (
                <div className="product-picker-message">No products match “{query.trim()}”.</div>
              )}
              <div className="product-picker-results" id={resultsId} role="listbox" aria-label="Product search results">
                {displayedProducts.map((item) => {
                  const alreadyInventoried = existingInventoryIds.has(item.id)
                  const selectedElsewhere = selectedIds.has(item.id)
                  const optionDisabled = alreadyInventoried || selectedElsewhere
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={false}
                      className="product-picker-option"
                      key={item.id}
                      disabled={optionDisabled}
                      onClick={() => chooseProduct(item)}
                    >
                      <span><strong>{item.name}</strong><small>#{item.id} · {item.category} · {item.gender}</small></span>
                      {alreadyInventoried
                        ? <em>Inventory exists</em>
                        : selectedElsewhere
                          ? <em>Already selected</em>
                          : <span className="product-picker-add">Choose</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function AddInventory({
  active,
  recentlyCreatedProducts,
  onSaved,
}: {
  active: boolean
  recentlyCreatedProducts: Product[]
  onSaved: () => void
}) {
  const [availableProducts, setAvailableProducts] = useState<Product[]>([])
  const [existingInventoryIds, setExistingInventoryIds] = useState<Set<number>>(new Set())
  const [records, setRecords] = useState<InventoryDraft[]>(() => [makeInventoryDraft()])
  const [loadingCatalog, setLoadingCatalog] = useState(true)
  const [hasLoadedCatalog, setHasLoadedCatalog] = useState(false)
  const [catalogLoadFailed, setCatalogLoadFailed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (!active || hasLoadedCatalog) return
    let activeRequest = true
    void Promise.all([getAllProducts(), getAllInventory()]).then(([products, inventory]) => {
      if (!activeRequest) return
      setAvailableProducts(products)
      setExistingInventoryIds(new Set(inventory.map((record) => record.productId)))
      setCatalogLoadFailed(false)
      setHasLoadedCatalog(true)
    }).catch((requestError: unknown) => {
      if (activeRequest) {
        setAvailableProducts([])
        setExistingInventoryIds(new Set())
        setCatalogLoadFailed(true)
        setError(requestError instanceof Error ? requestError.message : 'Unable to load products and check existing inventory.')
      }
    }).finally(() => {
      if (activeRequest) setLoadingCatalog(false)
    })

    return () => {
      activeRequest = false
    }
  }, [active, hasLoadedCatalog, reloadToken])

  const refreshProducts = () => {
    setError('')
    setLoadingCatalog(true)
    setHasLoadedCatalog(false)
    setReloadToken((current) => current + 1)
  }

  const selectProduct = async (recordKey: string, value: string) => {
    setError('')
    setSuccess('')
    if (!value) {
      setRecords((current) => current.map((record) => record.key === recordKey
        ? { ...record, productId: '', product: null, quantities: {}, loadingProduct: false }
        : record))
      return
    }

    const productId = Number(value)
    if (records.some((record) => record.key !== recordKey && Number(record.productId) === productId)) {
      setError('That product is already selected. Each product can only appear once in this submission.')
      return
    }

    setRecords((current) => current.map((record) => record.key === recordKey
      ? { ...record, productId: value, product: null, quantities: {}, loadingProduct: true }
      : record))
    try {
      const product = await productApi.getById(productId)
      if (!hasGeneratedInventoryIds(product)) {
        throw new Error(`ProductService did not return generated product, color, and size IDs for "${product.name}". Inventory cannot be created for this product.`)
      }
      setRecords((current) => current.map((record) => record.key === recordKey
        ? { ...record, product, loadingProduct: false }
        : record))
    } catch (requestError) {
      setRecords((current) => current.map((record) => record.key === recordKey
        ? { ...record, productId: '', product: null, loadingProduct: false }
        : record))
      setError(requestError instanceof Error ? requestError.message : 'Unable to load product details.')
    }
  }

  const changeQuantity = (recordKey: string, colorId: number | undefined, sizeId: number | undefined, value: string) => {
    const key = quantityKey(colorId, sizeId)
    setRecords((current) => current.map((record) => record.key === recordKey
      ? { ...record, quantities: { ...record.quantities, [key]: value } }
      : record))
  }

  const removeRecord = (recordKey: string) => {
    if (records.length <= 1) return
    const record = records.find((item) => item.key === recordKey)
    if (record?.product && !window.confirm(`Remove "${record.product.name}" from this inventory submission?`)) return
    setRecords((current) => current.filter((item) => item.key !== recordKey))
  }

  const saveInventory = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setSuccess('')
    try {
      const payload = buildInventoryPayload(records)
      await inventoryApi.add(payload)
      setSuccess(`${payload.length} inventory record${payload.length === 1 ? '' : 's'} saved.`)
      setRecords([makeInventoryDraft()])
      setLoadingCatalog(true)
      setHasLoadedCatalog(false)
      setReloadToken((current) => current + 1)
      onSaved()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save inventory.')
    } finally {
      setSubmitting(false)
    }
  }

  const selectedIds = new Set(records.map((record) => Number(record.productId)).filter(Boolean))

  return (
    <section className="management-page">
      <div className="page-heading">
        <div><p>WAREHOUSE SETUP</p><h1>Add Inventory</h1></div>
        <div className="heading-actions">
          <button type="button" className="secondary" onClick={refreshProducts} disabled={loadingCatalog}>
            {loadingCatalog ? <LoaderCircle size={16} className="spinning" /> : <RefreshCw size={16} />} Refresh availability
          </button>
          <button type="button" className="secondary" onClick={() => setRecords((current) => [...current, makeInventoryDraft()])}>
            <Plus size={16} /> Add Inventory
          </button>
        </div>
      </div>
      <div className="management-intro">
        Search ProductService by product name to choose an item. Product details and backend-generated IDs are loaded automatically; enter only the starting quantity for each size.
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      {success && <div className="alert success" role="status"><CheckCircle2 size={16} />{success}</div>}
      {loadingCatalog && <div className="loading-inline"><LoaderCircle size={17} className="spinning" /> Loading products and checking inventory...</div>}

      <form className="dynamic-form" onSubmit={saveInventory}>
        {records.map((record, recordIndex) => (
          <article className="dynamic-card inventory-draft-card" key={record.key}>
            <div className="dynamic-card-heading">
              <div><span className="section-kicker">INVENTORY RECORD {recordIndex + 1}</span><h2>Choose product</h2></div>
              <button type="button" className="icon-button danger" title="Remove inventory record" aria-label={`Remove inventory record ${recordIndex + 1}`} disabled={records.length <= 1} onClick={() => removeRecord(record.key)}>
                <Trash2 size={16} />
              </button>
            </div>
            <ProductPicker
              active={active}
              productId={record.productId}
              product={record.product}
              loadingProduct={record.loadingProduct}
              disabled={loadingCatalog || catalogLoadFailed}
              availableProducts={availableProducts}
              existingInventoryIds={existingInventoryIds}
              selectedIds={selectedIds}
              recentlyCreatedProducts={recentlyCreatedProducts}
              onSelect={(productId) => void selectProduct(record.key, String(productId))}
              onChange={() => void selectProduct(record.key, '')}
            />

            {record.loadingProduct && <div className="loading-inline"><LoaderCircle size={16} className="spinning" /> Loading product variants...</div>}
            {record.product && (
              <div className="selected-product-details">
                <div className="selected-product-heading">
                  <div><h3>{record.product.name}</h3><span>Product ID: {record.product.id} · Gender: {record.product.gender}</span></div>
                  <span className="status success">Product linked</span>
                </div>
                {record.product.colors.map((color) => (
                  <section className="inventory-color-table-card" key={color.colorId}>
                    <div className="inventory-color-table-heading">
                      <div><strong>{color.color}</strong><span>Color ID: {color.colorId}</span></div>
                      <span className="inventory-image-path">{color.images}</span>
                    </div>
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Size</th><th>Size ID</th><th>Starting quantity</th></tr></thead>
                        <tbody>
                          {color.sizes.map((size) => (
                            <tr key={size.sizeId}>
                              <td><strong>{size.size}</strong></td>
                              <td>{size.sizeId}</td>
                              <td>
                                <input
                                  className="inventory-quantity-input"
                                  type="number"
                                  min="1"
                                  step="1"
                                  required
                                  value={record.quantities[quantityKey(color.colorId, size.sizeId)] ?? ''}
                                  onChange={(event) => changeQuantity(record.key, color.colorId, size.sizeId, event.target.value)}
                                  aria-label={`Quantity for ${record.product?.name}, ${color.color}, size ${size.size}`}
                                  placeholder="Enter units"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))}
              </div>
            )}
          </article>
        ))}

        <div className="dynamic-form-actions">
          <button type="button" className="secondary" onClick={() => setRecords((current) => [...current, makeInventoryDraft()])}>
            <Plus size={16} /> Add Inventory
          </button>
          <button type="submit" className="primary" disabled={submitting || loadingCatalog || catalogLoadFailed || records.some((record) => record.loadingProduct)}>
            {submitting ? <><LoaderCircle size={16} className="spinning" /> Saving inventory...</> : <><Save size={16} /> Save Inventory</>}
          </button>
        </div>
        <JsonPreview data={inventoryPreview(records)} />
      </form>

    </section>
  )
}
