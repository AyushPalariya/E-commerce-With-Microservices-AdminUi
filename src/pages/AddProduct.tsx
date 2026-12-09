import { useState } from 'react'
import type { FormEvent } from 'react'
import { CheckCircle2, LoaderCircle, Plus, Save, Trash2 } from 'lucide-react'
import { productApi, type Product, type ProductCreate, type ProductGender } from '../api'
import { JsonPreview } from '../components/JsonPreview'
import { newFormKey } from '../utils/formKey'
import { hasGeneratedInventoryIds } from '../utils/productDto'

const genders: ProductGender[] = ['MALE', 'FEMALE', 'BOYS', 'GIRLS', 'UNISEX']

type SizeDraft = {
  key: string
  size: string
  amount: string
}

type ColorDraft = {
  key: string
  color: string
  colorOrderSequence: string
  images: string
  imageFile: File | null
  sizes: SizeDraft[]
}

type ProductDraft = {
  key: string
  category: string
  description: string
  name: string
  avgRating: string
  gender: ProductGender | ''
  discountPercentage: string
  colors: ColorDraft[]
}

function makeSize(): SizeDraft {
  return { key: newFormKey(), size: '', amount: '' }
}

function makeColor(sequence = 1): ColorDraft {
  return {
    key: newFormKey(),
    color: '',
    colorOrderSequence: String(sequence),
    images: '',
    imageFile: null,
    sizes: [makeSize()],
  }
}

function makeProduct(): ProductDraft {
  return {
    key: newFormKey(),
    category: '',
    description: '',
    name: '',
    avgRating: '',
    gender: '',
    discountPercentage: '0',
    colors: [makeColor()],
  }
}

function previewNumber(value: string) {
  return value.trim() ? Number(value) : null
}

function productPreview(drafts: ProductDraft[]) {
  return drafts.map((product) => ({
    category: product.category,
    description: product.description,
    name: product.name,
    colors: product.colors.map((color) => ({
      color: color.color,
      colorOrderSequence: previewNumber(color.colorOrderSequence),
      imageUpload: color.imageFile?.name || null,
      sizes: color.sizes.map((size) => ({
        size: size.size,
        amount: previewNumber(size.amount),
      })),
    })),
    avgRating: previewNumber(product.avgRating),
    gender: product.gender,
    discountPercentage: previewNumber(product.discountPercentage),
  }))
}

function buildProductPayload(drafts: ProductDraft[]): ProductCreate[] {
  if (drafts.length === 0) throw new Error('Add at least one product.')

  return drafts.map((product, productIndex) => {
    if (!product.name.trim() || !product.category.trim() || !product.description.trim()) {
      throw new Error(`Complete the name, category, and description for product ${productIndex + 1}.`)
    }
    if (!product.gender) throw new Error(`Choose a gender for ${product.name}.`)

    const avgRating = Number(product.avgRating)
    if (!product.avgRating.trim() || !Number.isFinite(avgRating) || avgRating < 0) {
      throw new Error(`Enter a valid non-negative rating for ${product.name}.`)
    }
    const discountPercentage = Number(product.discountPercentage)
    if (!product.discountPercentage.trim() || !Number.isSafeInteger(discountPercentage) ||
      discountPercentage < 0 || discountPercentage > 100) {
      throw new Error(`Discount for ${product.name} must be a whole number from 0 to 100.`)
    }
    if (product.colors.length === 0) throw new Error(`Add at least one color to ${product.name}.`)

    return {
      category: product.category.trim(),
      description: product.description.trim(),
      name: product.name.trim(),
      colors: product.colors.map((color, colorIndex) => {
        if (!color.color.trim() || !color.imageFile) {
          throw new Error(`Choose an image file for ${product.name}, color ${colorIndex + 1}.`)
        }
        const colorOrderSequence = Number(color.colorOrderSequence)
        if (!Number.isSafeInteger(colorOrderSequence) || colorOrderSequence <= 0) {
          throw new Error(`Color sequence for ${product.name} must be a positive whole number.`)
        }
        if (color.sizes.length === 0) throw new Error(`Add at least one size to ${product.name} / ${color.color}.`)

        return {
          color: color.color.trim(),
          colorOrderSequence,
          sizes: color.sizes.map((size) => {
            const amount = Number(size.amount)
            if (!size.size.trim() || !size.amount.trim() || !Number.isFinite(amount) || amount <= 0) {
              throw new Error(`Enter a size and positive price for ${product.name} / ${color.color}.`)
            }
            return { size: size.size.trim(), amount }
          }),
        }
      }),
      avgRating,
      gender: product.gender,
      discountPercentage,
    }
  })
}

function productHasDetails(product: ProductDraft) {
  return Boolean(product.name || product.category || product.description ||
    product.colors.some((color) => color.color || color.images || color.imageFile ||
      color.sizes.some((size) => size.size || size.amount)))
}

export function AddProduct({ onProductsCreated }: { onProductsCreated: (products: Product[]) => void }) {
  const [drafts, setDrafts] = useState<ProductDraft[]>(() => [makeProduct()])
  const [createdProducts, setCreatedProducts] = useState<Product[]>([])
  const [responseNeedsReview, setResponseNeedsReview] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const updateProduct = (key: string, field: keyof Omit<ProductDraft, 'key' | 'colors'>, value: string) => {
    setDrafts((current) => current.map((product) =>
      product.key === key ? { ...product, [field]: value } : product))
  }

  const updateColor = (
    productKey: string,
    colorKey: string,
    field: keyof Omit<ColorDraft, 'key' | 'sizes'>,
    value: string,
  ) => {
    setDrafts((current) => current.map((product) => product.key !== productKey ? product : {
      ...product,
      colors: product.colors.map((color) => color.key === colorKey ? { ...color, [field]: value } : color),
    }))
  }

  const updateSize = (
    productKey: string,
    colorKey: string,
    sizeKey: string,
    field: keyof Omit<SizeDraft, 'key'>,
    value: string,
  ) => {
    setDrafts((current) => current.map((product) => product.key !== productKey ? product : {
      ...product,
      colors: product.colors.map((color) => color.key !== colorKey ? color : {
        ...color,
        sizes: color.sizes.map((size) => size.key === sizeKey ? { ...size, [field]: value } : size),
      }),
    }))
  }

  const addColor = (productKey: string) => {
    setDrafts((current) => current.map((product) => product.key === productKey
      ? { ...product, colors: [...product.colors, makeColor(product.colors.length + 1)] }
      : product))
  }

  const removeColor = (productKey: string, colorKey: string) => {
    const product = drafts.find((item) => item.key === productKey)
    const color = product?.colors.find((item) => item.key === colorKey)
    if (!product || !color || product.colors.length <= 1) return
    if ((color.color || color.images || color.imageFile || color.sizes.some((size) => size.size || size.amount)) &&
      !window.confirm(`Remove color "${color.color || 'untitled'}" and its sizes?`)) return
    setDrafts((current) => current.map((item) => item.key === productKey
      ? { ...item, colors: item.colors.filter((entry) => entry.key !== colorKey) }
      : item))
  }

  const addSize = (productKey: string, colorKey: string) => {
    setDrafts((current) => current.map((product) => product.key !== productKey ? product : {
      ...product,
      colors: product.colors.map((color) => color.key === colorKey
        ? { ...color, sizes: [...color.sizes, makeSize()] }
        : color),
    }))
  }

  const removeSize = (productKey: string, colorKey: string, sizeKey: string) => {
    const color = drafts.find((item) => item.key === productKey)?.colors.find((item) => item.key === colorKey)
    const size = color?.sizes.find((item) => item.key === sizeKey)
    if (!color || !size || color.sizes.length <= 1) return
    if ((size.size || size.amount) && !window.confirm(`Remove size "${size.size || 'untitled'}"?`)) return
    setDrafts((current) => current.map((product) => product.key !== productKey ? product : {
      ...product,
      colors: product.colors.map((entry) => entry.key !== colorKey ? entry : {
        ...entry,
        sizes: entry.sizes.filter((item) => item.key !== sizeKey),
      }),
    }))
  }

  const removeProduct = (key: string) => {
    const product = drafts.find((item) => item.key === key)
    if (!product || drafts.length <= 1) return
    if (productHasDetails(product) && !window.confirm(`Remove product "${product.name || 'untitled'}" and all its variants?`)) return
    setDrafts((current) => current.filter((item) => item.key !== key))
  }

  const saveProducts = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setSuccess('')
    try {
      const payload = buildProductPayload(drafts)
      const imageUploads = drafts.flatMap((product, productIndex) => product.colors.flatMap((color) =>
        color.imageFile ? [{ productIndex, colorName: color.color.trim(), file: color.imageFile }] : [],
      ))
      if (imageUploads.some(({ file }) =>
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024,
      )) {
        throw new Error('Uploaded images must be JPG, PNG, or WEBP files no larger than 5 MB.')
      }
      if (imageUploads.length > 0) {
        const productsWithImages = new Set(imageUploads.map((image) => image.productIndex))
        if (productsWithImages.size !== drafts.length) {
          throw new Error('When uploading files, select at least one image for every product in the batch.')
        }
        const uploadTargets = imageUploads.map(({ productIndex, colorName }) =>
          `${productIndex}:${colorName.toLocaleLowerCase()}`,
        )
        if (new Set(uploadTargets).size !== uploadTargets.length) {
          throw new Error('Uploaded color names must be unique within each product.')
        }
      }
      const response = await productApi.add(payload, imageUploads)
      if (!Array.isArray(response)) {
        setResponseNeedsReview(true)
        throw new Error('ProductService did not return a product list. Check the saved products before retrying.')
      }
      setCreatedProducts(response)
      setResponseNeedsReview(true)
      if (response.length !== payload.length) {
        throw new Error('ProductService returned an unexpected number of products. Check the created products before retrying.')
      }
      if (!response.every(hasGeneratedInventoryIds)) {
        throw new Error('ProductService saved products but did not return product, color, and size IDs. Verify the live API response before adding inventory.')
      }

      onProductsCreated(response)
      setResponseNeedsReview(false)
      setSuccess(`${response.length} product${response.length === 1 ? '' : 's'} saved with backend-generated IDs. They are ready for inventory setup.`)
      setDrafts([makeProduct()])
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save products.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="management-page">
      <div className="page-heading">
        <div><p>CATALOG SETUP</p><h1>Add Product</h1></div>
        <div className="heading-actions">
          <button type="button" className="secondary" onClick={() => setDrafts((current) => [...current, makeProduct()])}>
            <Plus size={16} /> Add Product
          </button>
        </div>
      </div>
      <div className="management-intro">
        Add products as a batch and upload an image for every color. JPG, PNG, or WEBP files up to 5 MB are supported. Product, color, and size IDs are generated by ProductService.
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      {success && <div className="alert success" role="status"><CheckCircle2 size={16} />{success}</div>}

      {createdProducts.length > 0 && (
        <section className="panel created-products-panel">
          <div className="panel-heading">
            <div><h2>Latest ProductService response</h2><p>Generated IDs are stored here and available to Add Inventory.</p></div>
            <button type="button" className="text-button" disabled={responseNeedsReview} onClick={() => setCreatedProducts([])}>Dismiss</button>
          </div>
          <div className="created-product-list">
            {createdProducts.map((product, index) => (
              <div className="created-product-row" key={product?.id ?? index}>
                <strong>{product?.name || 'Product name unavailable'}</strong><span>Product ID {product?.id ?? 'missing'}</span>
                <span>{(product?.colors ?? []).map((color) => `${color.color} #${color.colorId ?? 'missing'}: ${(color.sizes ?? []).map((size) => `${size.size} #${size.sizeId ?? 'missing'}`).join(', ')}`).join(' · ')}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <form className="dynamic-form" onSubmit={saveProducts}>
        {drafts.map((product, productIndex) => (
          <article className="dynamic-card product-draft-card" key={product.key}>
            <div className="dynamic-card-heading">
              <div><span className="section-kicker">PRODUCT {productIndex + 1}</span><h2>Product details</h2></div>
              <button type="button" className="icon-button danger" title="Remove product" aria-label={`Remove product ${productIndex + 1}`} disabled={drafts.length <= 1} onClick={() => removeProduct(product.key)}>
                <Trash2 size={16} />
              </button>
            </div>
            <div className="product-fields-grid">
              <label>Product name<input value={product.name} onChange={(event) => updateProduct(product.key, 'name', event.target.value)} placeholder="Cotton Shirt" required /></label>
              <label>Category<input value={product.category} onChange={(event) => updateProduct(product.key, 'category', event.target.value)} placeholder="Casual Shirt" required /></label>
              <label>Gender
                <select value={product.gender} onChange={(event) => updateProduct(product.key, 'gender', event.target.value)} required>
                  <option value="">Select gender</option>
                  {genders.map((gender) => <option key={gender} value={gender}>{gender}</option>)}
                </select>
              </label>
              <label>Average rating<input type="number" min="0" step="0.1" value={product.avgRating} onChange={(event) => updateProduct(product.key, 'avgRating', event.target.value)} placeholder="4.5" required /></label>
              <label>Discount (%)<input type="number" min="0" max="100" step="1" value={product.discountPercentage} onChange={(event) => updateProduct(product.key, 'discountPercentage', event.target.value)} required /></label>
              <label className="product-description-field">Description<textarea value={product.description} onChange={(event) => updateProduct(product.key, 'description', event.target.value)} placeholder="Premium cotton shirt" required /></label>
            </div>

            <div className="nested-section-heading">
              <div><h3>Colors</h3><p>Add the color variants for this product.</p></div>
              <button type="button" className="secondary compact" onClick={() => addColor(product.key)}><Plus size={14} /> Add Color</button>
            </div>
            <div className="color-draft-list">
              {product.colors.map((color, colorIndex) => (
                <section className="color-draft-card" key={color.key}>
                  <div className="nested-card-heading">
                    <strong>Color {colorIndex + 1}</strong>
                    <button type="button" className="text-button danger" disabled={product.colors.length <= 1} onClick={() => removeColor(product.key, color.key)}>Remove color</button>
                  </div>
                  <div className="color-fields-grid">
                    <label>Color name<input value={color.color} onChange={(event) => updateColor(product.key, color.key, 'color', event.target.value)} placeholder="Black" required /></label>
                    <label>Color sequence<input type="number" min="1" step="1" value={color.colorOrderSequence} onChange={(event) => updateColor(product.key, color.key, 'colorOrderSequence', event.target.value)} required /></label>
                    <label className="color-image-field">Upload image<input key={`${product.key}-${color.key}-${color.imageFile?.name ?? 'empty'}`} type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => {
                      const imageFile = event.target.files?.[0] ?? null
                      setDrafts((current) => current.map((item) => item.key !== product.key ? item : {
                        ...item,
                        colors: item.colors.map((entry) => entry.key === color.key ? { ...entry, imageFile } : entry),
                      }))
                    }} /><small>{color.imageFile ? <>Selected: {color.imageFile.name} <button type="button" className="text-button" onClick={() => setDrafts((current) => current.map((item) => item.key !== product.key ? item : {
                      ...item,
                      colors: item.colors.map((entry) => entry.key === color.key ? { ...entry, imageFile: null } : entry),
                    }))}>Remove</button></> : 'JPG, PNG, or WEBP · max 5 MB'}</small></label>
                  </div>
                  <div className="nested-section-heading size-section-heading">
                    <div><h4>Sizes & prices</h4></div>
                    <button type="button" className="text-button add-size-button" onClick={() => addSize(product.key, color.key)}><Plus size={14} /> Add Size</button>
                  </div>
                  <div className="size-draft-list">
                    {color.sizes.map((size, sizeIndex) => (
                      <div className="size-draft-row" key={size.key}>
                        <span className="size-row-index">Size {sizeIndex + 1}</span>
                        <label>Size<input value={size.size} onChange={(event) => updateSize(product.key, color.key, size.key, 'size', event.target.value)} placeholder="S" required /></label>
                        <label>Price (amount)<input type="number" min="0.01" step="0.01" value={size.amount} onChange={(event) => updateSize(product.key, color.key, size.key, 'amount', event.target.value)} placeholder="799" required /></label>
                        <button type="button" className="icon-button danger" title="Remove size" aria-label={`Remove size ${sizeIndex + 1}`} disabled={color.sizes.length <= 1} onClick={() => removeSize(product.key, color.key, size.key)}><Trash2 size={15} /></button>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </article>
        ))}

        <div className="dynamic-form-actions">
          <button type="button" className="secondary" onClick={() => setDrafts((current) => [...current, makeProduct()])}><Plus size={16} /> Add Product</button>
          <button type="submit" className="primary" disabled={loading || responseNeedsReview}>
            {loading ? <><LoaderCircle size={16} className="spinning" /> Saving products...</> : responseNeedsReview ? 'Review ProductService response' : <><Save size={16} /> Save Products</>}
          </button>
        </div>
        <JsonPreview data={productPreview(drafts)} />
      </form>
    </section>
  )
}
