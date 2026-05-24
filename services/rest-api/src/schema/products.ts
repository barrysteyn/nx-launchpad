import {
  defineEntity,
  text,
  integer,
  jsonb,
  pgEnum,
} from '@framework/define-entity';

const productStatus = pgEnum('product_status', [
  'AVAILABLE',
  'OUT_OF_STOCK',
  'DISCONTINUED',
]);
// Re-export the drizzle enum so drizzle-kit emits CREATE TYPE in the migration.
export const productStatusEnum = productStatus.drizzle;

export default defineEntity({
  table: 'products',
  columns: {
    name: text({ notNull: true }),
    priceCents: integer({ notNull: true }),
    status: productStatus({ notNull: true }),
    data: jsonb<{ description: string; tags: string[]; sku: string }>({
      notNull: true,
    }),
  },
  indexes: [{ on: "data->>'sku'", name: 'products_sku_idx' }],
  meta: {
    name: { label: 'Product Name', filterable: true, sortable: true },
    priceCents: { label: 'Price (cents)', sortable: true },
  },
});
