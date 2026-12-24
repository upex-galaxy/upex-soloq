interface PaginationRangeInput {
  page: number;
  limit: number;
  total: number;
}

export function formatPaginationRange({ page, limit, total }: PaginationRangeInput): string {
  const start = (page - 1) * limit + 1;
  if (start > total) return `Mostrando 0 de ${total} facturas`;
  const end = Math.min(page * limit, total);
  return `Mostrando ${start}-${end} de ${total} facturas`;
}
