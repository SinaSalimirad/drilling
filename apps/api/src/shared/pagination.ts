export function pagination(query: { page?: string; page_size?: string }) {
  const page = Number(query.page ?? 1)
  const limit = Number(query.page_size ?? 25)
  return {
    limit,
    offset: (page - 1) * limit,
    info: (total: number) => ({
      page,
      page_size: limit,
      total_items: total,
      total_pages: Math.ceil(total / limit),
    }),
  }
}
