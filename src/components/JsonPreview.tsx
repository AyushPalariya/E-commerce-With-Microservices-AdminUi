export function JsonPreview({ data }: { data: unknown }) {
  return (
    <details className="json-preview">
      <summary>Preview request JSON</summary>
      <pre>{JSON.stringify(data, null, 2)}</pre>
    </details>
  )
}
