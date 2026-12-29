/** Lo que otras funcionalidades pueden usar del inventario. */
export { CatalogRepository } from './data/catalog.repository';
export { StockRepository } from './data/stock.repository';
export type { DisplayUnit, Place, Product, ProductDetails } from './domain/product';
export { WASTE_REASONS } from './domain/movement';
export { inFilter, withStock, type Lot, type StockedProduct } from './domain/stock';
