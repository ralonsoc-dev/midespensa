/** Lo que otras funcionalidades pueden usar del inventario. */
export { CatalogRepository } from './data/catalog.repository';
export { StockRepository } from './data/stock.repository';
export type { DisplayUnit, Place, Product, ProductDetails } from './domain/product';
export { withStock, type Lot, type StockedProduct } from './domain/stock';
