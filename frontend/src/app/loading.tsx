export default function Loading() {
  return (
    <div className="wrap page-space" role="status" aria-busy="true">
      <span className="sr-only">Loading the collection</span>
      <div className="skeleton-title" />
      <div className="product-grid">
        {[0, 1, 2, 3].map((item) => <div className="skeleton-product" key={item} />)}
      </div>
    </div>
  );
}
