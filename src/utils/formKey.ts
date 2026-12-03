let nextKey = 0

export function newFormKey() {
  nextKey += 1
  return `form-${nextKey}`
}
