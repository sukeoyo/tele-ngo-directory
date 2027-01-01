export class DbError extends Error {
  constructor(message: string, readonly status: number, readonly detail?: unknown) {
    super(message);
  }

  /** The Postgres or PostgREST error code, such as 23505 or PGRST116. */
  get code(): string | undefined {
    const d = this.detail;
    return d && typeof d === "object" && "code" in d ? String(d.code) : undefined;
  }
}
