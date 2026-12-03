import type { Product } from '../api'

function isPositiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function hasGeneratedInventoryIds(product: Product): boolean {
  return Boolean(product) &&
    isPositiveId(product.id) &&
    Array.isArray(product.colors) &&
    product.colors.length > 0 &&
    product.colors.every((color) =>
      isPositiveId(color.colorId) &&
      Array.isArray(color.sizes) &&
      color.sizes.length > 0 &&
      color.sizes.every((size) => isPositiveId(size.sizeId)),
    )
}
